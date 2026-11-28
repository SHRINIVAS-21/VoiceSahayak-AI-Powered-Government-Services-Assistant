import type { LanguageCode } from '../types';
import { LANGUAGES } from '../data/languages';
import { downsampleFloat32, encodeMono16BitWav } from './wisprFlow';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getBrowserSpeechRecognition(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export interface VoiceRecorderController {
  stop: () => void;
  mode: 'webspeech' | 'mediarecorder';
}

export async function startVoiceCapture(params: {
  language: LanguageCode;
  onInterimText?: (text: string) => void;
  onFinalText: (text: string) => void;
  onTranscribingStart?: () => void;
  onError: (message: string) => void;
  onEnd: () => void;
}): Promise<VoiceRecorderController | null> {
  const locale = LANGUAGES[params.language].speechLocale;
  const SpeechRec = getBrowserSpeechRecognition();

  // Primary path: Instant browser SpeechRecognition when available
  if (SpeechRec) {
    try {
      const recognition = new SpeechRec();
      recognition.lang = locale;
      recognition.continuous = false;
      recognition.interimResults = true;

      let latestTranscript = '';
      let delivered = false;

      recognition.onresult = (event) => {
        let interim = '';
        let finalChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0]?.transcript || '';
          if (result.isFinal) {
            finalChunk += text;
          } else {
            interim += text;
          }
        }
        latestTranscript = (finalChunk || interim).trim();
        if (interim && params.onInterimText) {
          params.onInterimText(interim.trim());
        }
        if (finalChunk.trim()) {
          delivered = true;
          params.onFinalText(finalChunk.trim());
        }
      };

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          params.onError(
            'Microphone access was blocked. Please allow microphone permission in your browser or type your question.'
          );
        } else if (event.error !== 'aborted' && event.error !== 'no-speech') {
          params.onError(`Voice recognition paused (${event.error}). You can try again or type below.`);
        }
      };

      recognition.onend = () => {
        if (!delivered && latestTranscript) {
          params.onFinalText(latestTranscript);
        }
        params.onEnd();
      };

      recognition.start();
      return {
        mode: 'webspeech',
        stop: () => {
          try {
            recognition.stop();
          } catch {
            params.onEnd();
          }
        },
      };
    } catch {
      // Fall through to MediaRecorder + Gemini Transcribe
    }
  }

  // Fallback path: MediaRecorder + server-side gemini-3.5-transcribe
  return startGeminiAudioRecording({
    language: params.language,
    onFinalText: params.onFinalText,
    onTranscribingStart: params.onTranscribingStart,
    onError: params.onError,
    onEnd: params.onEnd,
  });
}

/**
 * Direct microphone audio recording -> server-side Gemini 3.5 Transcribe (/api/transcribe).
 * Works across browsers regardless of Web Speech API availability and handles regional accents.
 */
export async function startGeminiAudioRecording(params: {
  language: LanguageCode;
  onFinalText: (text: string) => void;
  onTranscribingStart?: () => void;
  onError: (message: string) => void;
  onEnd: () => void;
}): Promise<VoiceRecorderController | null> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    !navigator.mediaDevices.getUserMedia ||
    typeof MediaRecorder === 'undefined'
  ) {
    params.onError(
      'Audio recording is unavailable in this browser environment. Please type your question or choose a sample prompt.'
    );
    params.onEnd();
    return null;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mimeType = MediaRecorder.isTypeSupported('audio/webm')
      ? 'audio/webm'
      : MediaRecorder.isTypeSupported('audio/mp4')
      ? 'audio/mp4'
      : '';
    const recorder = mimeType
      ? new MediaRecorder(stream, { mimeType })
      : new MediaRecorder(stream);
    const resolvedMime = mimeType || recorder.mimeType || 'audio/webm';
    const chunks: Blob[] = [];

    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };

    recorder.onstop = async () => {
      stream.getTracks().forEach((track) => track.stop());
      if (chunks.length === 0) {
        params.onEnd();
        return;
      }
      params.onTranscribingStart?.();
      try {
        const blob = new Blob(chunks, { type: resolvedMime });
        const base64 = await blobToBase64(blob);
        const resp = await fetch('/api/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64: base64,
            mimeType: resolvedMime,
            language: params.language,
          }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          params.onError(data.error || 'Could not transcribe audio.');
        } else if (data.transcript && String(data.transcript).trim()) {
          params.onFinalText(String(data.transcript).trim());
        } else {
          params.onError('No speech was detected in the recording. Please try speaking closer to the microphone.');
        }
      } catch {
        params.onError('Could not connect to transcription service.');
      } finally {
        params.onEnd();
      }
    };

    recorder.start();
    return {
      mode: 'mediarecorder',
      stop: () => {
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
      },
    };
  } catch {
    params.onError(
      'Microphone could not be accessed. Please enable microphone permission or type your question.'
    );
    params.onEnd();
    return null;
  }
}

export interface WisprFlowRecorder {
  stopAndGetAudio: () => Promise<{ audioBase64: string; mimeType: string } | null>;
  cancel: () => void;
}

/**
 * Wispr Flow live microphone capture with real-time Web Audio volume level metering
 * for smooth waveform animation, returning raw base64 audio for any-language transcription.
 */
export async function startWisprFlowCapture(params: {
  onLevel?: (level: number) => void;
  onError: (message: string) => void;
}): Promise<WisprFlowRecorder | null> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    !navigator.mediaDevices.getUserMedia ||
    typeof MediaRecorder === 'undefined'
  ) {
    params.onError(
      'Microphone recording is unavailable in this browser. You can still type or paste in any language below.'
    );
    return null;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mimeType = MediaRecorder.isTypeSupported('audio/webm')
      ? 'audio/webm'
      : MediaRecorder.isTypeSupported('audio/mp4')
      ? 'audio/mp4'
      : '';
    const recorder = mimeType
      ? new MediaRecorder(stream, { mimeType })
      : new MediaRecorder(stream);
    const resolvedMime = mimeType || recorder.mimeType || 'audio/webm';
    const chunks: Blob[] = [];

    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };

    // Real-time RMS audio level meter via AudioContext AnalyserNode
    let audioCtx: AudioContext | null = null;
    let rafId: number | null = null;
    try {
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtxCtor && params.onLevel) {
        audioCtx = new AudioCtxCtor();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const dataArray = new Uint8Array(analyser.fftSize);
        const tick = () => {
          analyser.getByteTimeDomainData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) {
            const v = (dataArray[i] - 128) / 128;
            sum += v * v;
          }
          const rms = Math.sqrt(sum / dataArray.length);
          params.onLevel?.(Math.min(1, rms * 4.5));
          rafId = window.requestAnimationFrame(tick);
        };
        rafId = window.requestAnimationFrame(tick);
      }
    } catch {
      // Audio meter is optional; recording continues cleanly
    }

    const cleanup = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (audioCtx) {
        void audioCtx.close().catch(() => {});
        audioCtx = null;
      }
      stream.getTracks().forEach((t) => t.stop());
      params.onLevel?.(0);
    };

    recorder.start();

    return {
      stopAndGetAudio: () =>
        new Promise((resolve) => {
          if (recorder.state === 'inactive') {
            cleanup();
            resolve(null);
            return;
          }
          recorder.onstop = async () => {
            cleanup();
            if (chunks.length === 0) {
              resolve(null);
              return;
            }
            try {
              const rawBlob = new Blob(chunks, { type: resolvedMime });
              const wavResult = await convertBlobTo16kWavBase64(rawBlob);
              if (wavResult) {
                resolve(wavResult);
              } else {
                const audioBase64 = await blobToBase64(rawBlob);
                resolve({ audioBase64, mimeType: resolvedMime });
              }
            } catch {
              resolve(null);
            }
          };
          recorder.stop();
        }),
      cancel: () => {
        recorder.onstop = () => {
          cleanup();
        };
        if (recorder.state !== 'inactive') {
          recorder.stop();
        } else {
          cleanup();
        }
      },
    };
  } catch {
    params.onError(
      'Microphone access was blocked. Allow microphone permission or type your question in any language below.'
    );
    return null;
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const commaIndex = res.indexOf(',');
      resolve(commaIndex >= 0 ? res.slice(commaIndex + 1) : res);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function convertBlobTo16kWavBase64(
  blob: Blob
): Promise<{ audioBase64: string; mimeType: string } | null> {
  try {
    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtxCtor) return null;

    const arrayBuffer = await blob.arrayBuffer();
    const ctx = new AudioCtxCtor();
    try {
      const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
      const mono = new Float32Array(audioBuffer.length);
      const channels = audioBuffer.numberOfChannels;
      for (let ch = 0; ch < channels; ch++) {
        const chData = audioBuffer.getChannelData(ch);
        for (let i = 0; i < audioBuffer.length; i++) {
          mono[i] += chData[i] / channels;
        }
      }
      const downsampled = downsampleFloat32(mono, audioBuffer.sampleRate, 16000);
      const wavBytes = encodeMono16BitWav(downsampled, 16000);
      const wavBlob = new Blob([wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' });
      const audioBase64 = await blobToBase64(wavBlob);
      return { audioBase64, mimeType: 'audio/wav' };
    } finally {
      await ctx.close().catch(() => {});
    }
  } catch {
    return null;
  }
}

let activeAudioElement: HTMLAudioElement | null = null;

export function stopSpeaking(): void {
  if (activeAudioElement) {
    activeAudioElement.pause();
    activeAudioElement.currentTime = 0;
    activeAudioElement = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export async function speakTextAloud(
  text: string,
  language: LanguageCode,
  callbacks: {
    onStart?: () => void;
    onEnd?: () => void;
    onError?: (msg: string) => void;
    spokenLanguageName?: string;
  }
): Promise<void> {
  stopSpeaking();
  const cleanText = text.replace(/[*_`#]/g, '').trim();
  if (!cleanText) return;

  try {
    const resp = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: cleanText,
        language,
        ...(callbacks.spokenLanguageName
          ? { spokenLanguageName: callbacks.spokenLanguageName }
          : {}),
      }),
    });

    if (resp.ok) {
      const data = await resp.json();
      if (data.audioBase64) {
        const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
        activeAudioElement = audio;
        audio.onplay = () => callbacks.onStart?.();
        audio.onended = () => {
          activeAudioElement = null;
          callbacks.onEnd?.();
        };
        audio.onerror = () => {
          activeAudioElement = null;
          speakWithBrowserFallback(cleanText, language, callbacks);
        };
        await audio.play();
        return;
      }
    }
  } catch {
    // Fall back to browser SpeechSynthesis
  }

  speakWithBrowserFallback(cleanText, language, callbacks);
}

function speakWithBrowserFallback(
  text: string,
  language: LanguageCode,
  callbacks: {
    onStart?: () => void;
    onEnd?: () => void;
    onError?: (msg: string) => void;
  }
) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    callbacks.onError?.('Audio playback is unavailable in this browser.');
    callbacks.onEnd?.();
    return;
  }
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = LANGUAGES[language].speechLocale;
  utterance.rate = 0.95;
  utterance.onstart = () => callbacks.onStart?.();
  utterance.onend = () => callbacks.onEnd?.();
  utterance.onerror = () => callbacks.onEnd?.();
  window.speechSynthesis.speak(utterance);
}
