import type { LanguageCode } from '../types/index.ts';

export interface WisprMatchedScheme {
  id: string;
  name: string;
  shortName: string;
  ministry: string;
  benefitHeadline: string;
  officialPortalName: string;
  officialPortalUrl: string;
  helpline: string;
  eligibilitySummary: string;
}

export interface WisprFlowResult {
  rawTranscript: string;
  cleanedText: string;
  detectedLanguageName: string;
  detectedLanguageCode: string;
  englishSearchIntent: string;
  spokenGuidance: string;
  matchedSchemes: WisprMatchedScheme[];
  modelUsed: string;
}

const UI_LANGUAGE_SET = new Set<LanguageCode>(['en', 'hi', 'te', 'ta', 'bn', 'mr']);

/**
 * Maps any ISO-639-1 / BCP-47 detected language tag (e.g. "hi-IN", "kn", "gu", "te")
 * to a valid UI LanguageCode so localStorage and Firestore schema validation always succeed,
 * while Wispr Flow preserves the full detected language name for responses and TTS.
 */
export function mapDetectedLanguageToUiCode(
  detectedCode: string | undefined,
  fallback: LanguageCode = 'en'
): LanguageCode {
  if (!detectedCode || typeof detectedCode !== 'string') return fallback;
  const base = detectedCode.trim().toLowerCase().split(/[-_]/)[0] as LanguageCode;
  if (UI_LANGUAGE_SET.has(base)) {
    return base;
  }
  return fallback;
}

/**
 * Normalizes raw dictation text cleanly while preserving native scripts.
 */
export function cleanWisprTranscript(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^["'“”]+|["'“”]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1000);
}

/**
 * Downsamples a mono Float32 PCM buffer from inputSampleRate to targetSampleRate (default 16kHz).
 */
export function downsampleFloat32(
  samples: Float32Array,
  inputSampleRate: number,
  targetSampleRate = 16000
): Float32Array {
  if (
    !samples.length ||
    !Number.isFinite(inputSampleRate) ||
    inputSampleRate <= targetSampleRate
  ) {
    return samples;
  }
  const ratio = inputSampleRate / targetSampleRate;
  const newLength = Math.max(1, Math.round(samples.length / ratio));
  const result = new Float32Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;

  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.min(
      samples.length,
      Math.round((offsetResult + 1) * ratio)
    );
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer; i++) {
      accum += samples[i];
      count++;
    }
    result[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

/**
 * Encodes mono Float32 PCM samples (-1..1) into a standard 16-bit PCM RIFF WAV byte array
 * (16kHz mono 16-bit PCM is the exact input format expected by the Wispr Flow REST API).
 */
export function encodeMono16BitWav(
  samples: Float32Array,
  sampleRate = 16000
): Uint8Array {
  const dataLength = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeAscii(36, 'data');
  view.setUint32(40, dataLength, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(
      offset,
      clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff,
      true
    );
  }

  return new Uint8Array(buffer);
}

