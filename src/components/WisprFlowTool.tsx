import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  AudioLines,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FileCheck,
  Globe,
  Mic,
  Send,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { isSafeGovernmentUrl } from '../lib/ragEngine';
import {
  speakTextAloud,
  startWisprFlowCapture,
  stopSpeaking,
  type WisprFlowRecorder,
} from '../lib/voiceClient';
import {
  mapDetectedLanguageToUiCode,
  type WisprFlowResult,
} from '../lib/wisprFlow';
import type { CitizenProfile, LanguageCode } from '../types';

interface WisprFlowToolProps {
  language: LanguageCode;
  profile: CitizenProfile;
  onOpenSchemeApplication: (schemeId: string) => void;
  onRecordRecentQuery: (entry: {
    text: string;
    language: LanguageCode;
    source: 'voice' | 'transcribe' | 'typed';
  }) => void;
}

const ANY_LANGUAGE_EXAMPLES = [
  {
    label: 'ಕನ್ನಡ · Farmer Support',
    text: 'ನಾನು ಕರ್ನಾಟಕದ ಸಣ್ಣ ರೈತ, ಕಿಸಾನ್ ಸಹಾಯಧನ ಮತ್ತು ಬೆಳೆ ವಿಮೆ ಯೋಜನೆ ಬೇಕು',
  },
  {
    label: 'ગુજરાતી · Senior Health & Pension',
    text: 'મારી 72 વર્ષની માતા માટે મફત હોસ્પિટલ સારવાર અને વૃદ્ધાવસ્થા પેન્શન યોજના બતાવો',
  },
  {
    label: 'ਪੰਜਾਬੀ · Small Business Loan',
    text: 'ਮੈਂ ਆਪਣੀ ਛੋਟੀ ਦੁਕਾਨ ਵਧਾਉਣ ਲਈ ਸਰਕਾਰੀ ਲੋਨ ਸਕੀਮ ਚੈੱਕ ਕਰਨੀ ਹੈ',
  },
];

const WAVE_BAR_MULTIPLIERS = [0.45, 0.78, 1, 0.85, 0.62, 0.92, 0.5];

export function WisprFlowTool({
  language,
  profile,
  onOpenSchemeApplication,
  onRecordRecentQuery,
}: WisprFlowToolProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [quickInput, setQuickInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<WisprFlowResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);

  const recorderRef = useRef<WisprFlowRecorder | null>(null);
  const isRecordingRef = useRef(false);
  isRecordingRef.current = isRecording;

  useEffect(() => {
    if (!isRecording) {
      setRecordingSeconds(0);
      return;
    }
    const id = window.setInterval(() => {
      setRecordingSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRecording]);

  useEffect(() => {
    return () => {
      recorderRef.current?.cancel();
      stopSpeaking();
    };
  }, []);

  const runWisprFlowRequest = async (payload: {
    audioBase64?: string;
    mimeType?: string;
    text?: string;
    source: 'transcribe' | 'typed';
  }) => {
    setErrorMsg(null);
    setIsProcessing(true);
    setIsOpen(true);
    stopSpeaking();
    setIsSpeaking(false);
    setIsLoadingAudio(false);

    try {
      const resp = await fetch('/api/wispr-flow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(payload.audioBase64
            ? {
                audioBase64: payload.audioBase64,
                mimeType: payload.mimeType || 'audio/webm',
              }
            : { text: payload.text }),
          state: profile.state,
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        setErrorMsg(
          data.error ||
            'Wispr Flow could not process your request right now. Please try again.'
        );
        return;
      }

      const flowResult = data as WisprFlowResult;
      setResult(flowResult);
      setQuickInput('');

      if (flowResult.cleanedText) {
        onRecordRecentQuery({
          text: flowResult.cleanedText,
          language: mapDetectedLanguageToUiCode(
            flowResult.detectedLanguageCode,
            language
          ),
          source: payload.source,
        });
      }
    } catch {
      setErrorMsg(
        'Connection interrupted while contacting Wispr Flow. Please try again.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleToggleRecording = async () => {
    if (isProcessing) return;

    if (isRecording && recorderRef.current) {
      setIsRecording(false);
      const captured = await recorderRef.current.stopAndGetAudio();
      recorderRef.current = null;
      if (!captured) {
        setErrorMsg(
          'No audio was captured. Try speaking for at least 1–2 seconds.'
        );
        return;
      }
      await runWisprFlowRequest({
        audioBase64: captured.audioBase64,
        mimeType: captured.mimeType,
        source: 'transcribe',
      });
      return;
    }

    stopSpeaking();
    setIsSpeaking(false);
    setErrorMsg(null);
    setIsOpen(true);

    const recorder = await startWisprFlowCapture({
      onLevel: (lvl) => setAudioLevel(lvl),
      onError: (msg) => {
        setErrorMsg(msg);
        setIsRecording(false);
      },
    });

    if (recorder) {
      recorderRef.current = recorder;
      setIsRecording(true);
    }
  };

  // Global Alt+Space shortcut for instant Wispr Flow dictation anywhere in the app
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.code === 'Space') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        void handleToggleRecording();
      } else if (e.key === 'Escape' && isOpen && !isRecordingRef.current) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleCopyCleaned = async () => {
    if (!result?.cleanedText) return;
    try {
      await navigator.clipboard.writeText(result.cleanedText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setErrorMsg('Could not copy to clipboard in this browser.');
    }
  };

  const handleListenGuidance = async () => {
    if (!result?.spokenGuidance) return;
    if (isSpeaking || isLoadingAudio) {
      stopSpeaking();
      setIsSpeaking(false);
      setIsLoadingAudio(false);
      return;
    }

    setIsLoadingAudio(true);
    const uiLang = mapDetectedLanguageToUiCode(
      result.detectedLanguageCode,
      language
    );
    await speakTextAloud(result.spokenGuidance, uiLang, {
      spokenLanguageName: result.detectedLanguageName,
      onStart: () => {
        setIsLoadingAudio(false);
        setIsSpeaking(true);
      },
      onEnd: () => {
        setIsLoadingAudio(false);
        setIsSpeaking(false);
      },
      onError: (msg) => {
        setIsLoadingAudio(false);
        setIsSpeaking(false);
        setErrorMsg(msg);
      },
    });
  };

  const formatTimer = (sec: number) =>
    `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <div
      data-testid="wispr-flow-container"
      className="fixed bottom-4 right-4 left-4 sm:left-auto z-40 flex flex-col items-end gap-3 pointer-events-none no-print"
    >
      {/* Expanded Wispr Flow Panel */}
      {isOpen && (
        <section
          aria-label="Wispr Flow Any-Language Scheme Checker"
          data-testid="wispr-flow-panel"
          className="pointer-events-auto w-full sm:w-[460px] max-h-[76vh] flex flex-col bg-white border border-[#D8CFC3] rounded-2xl shadow-2xl overflow-hidden"
        >
          {/* Sheet Header */}
          <div className="px-5 py-4 bg-[#1B3B6F] text-white flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <AudioLines className="w-5 h-5 text-[#F6B28B] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <h2 className="font-editorial text-lg font-semibold leading-tight">
                  Wispr Flow
                </h2>
                <p className="text-xs text-white/80 truncate">
                  Speak any language · Auto-clean dictation &amp; instant scheme check
                </p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Close Wispr Flow panel"
              onClick={() => {
                if (isRecording) {
                  recorderRef.current?.cancel();
                  recorderRef.current = null;
                  setIsRecording(false);
                }
                setIsOpen(false);
              }}
              className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="p-5 space-y-4 overflow-y-auto">
            {/* Direct Voice Capture Control */}
            <div className="p-4 rounded-xl bg-[#FAF8F4] border border-[#E4DDD3] space-y-3">
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  data-testid="wispr-flow-record-btn"
                  disabled={isProcessing}
                  onClick={() => void handleToggleRecording()}
                  className={`inline-flex items-center gap-2.5 px-4 py-2.5 min-h-[44px] rounded-xl text-sm font-medium text-white transition-colors disabled:opacity-60 cursor-pointer ${
                    isRecording
                      ? 'bg-[#B42318] hover:bg-[#912018]'
                      : 'bg-[#C25314] hover:bg-[#A3430E]'
                  }`}
                >
                  {isRecording ? (
                    <>
                      <Square className="w-4 h-4 fill-current" aria-hidden="true" />
                      <span>Stop &amp; Check ({formatTimer(recordingSeconds)})</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-4 h-4" aria-hidden="true" />
                      <span>Speak in Any Language</span>
                    </>
                  )}
                </button>

                {isRecording ? (
                  <div
                    aria-hidden="true"
                    className="flex items-center gap-1 h-8 px-2.5 rounded-lg bg-white border border-[#E4DDD3]"
                  >
                    {WAVE_BAR_MULTIPLIERS.map((mult, idx) => {
                      const heightPx = Math.max(
                        5,
                        Math.round(6 + audioLevel * 20 * mult)
                      );
                      return (
                        <span
                          key={idx}
                          className="w-1 rounded-full bg-[#C25314] transition-[height] duration-75"
                          style={{ height: `${heightPx}px` }}
                        />
                      );
                    })}
                  </div>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs text-[#525866]">
                    <Globe className="w-3.5 h-3.5 text-[#1B3B6F]" aria-hidden="true" />
                    <span>Auto-detect</span>
                  </span>
                )}
              </div>

              <p className="text-xs text-[#525866] leading-relaxed">
                Speak naturally in Hindi, Kannada, Telugu, Tamil, Gujarati, Punjabi, Malayalam, Bengali, Marathi, Odia, Urdu, Hinglish, or English—no language switch needed.
              </p>
            </div>

            {/* Any-Language Text / Paste Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!quickInput.trim() || isProcessing) return;
                void runWisprFlowRequest({
                  text: quickInput.trim(),
                  source: 'typed',
                });
              }}
              className="flex gap-2"
            >
              <label htmlFor="wispr-flow-text-input" className="sr-only">
                Type or paste your scheme question in any language
              </label>
              <input
                id="wispr-flow-text-input"
                data-testid="wispr-flow-input"
                type="text"
                value={quickInput}
                onChange={(e) => setQuickInput(e.target.value)}
                placeholder="Or type in any language (ಕನ್ನಡ, ગુજરાતી, ਪੰਜਾਬੀ, हिन्दी...)"
                className="flex-1 min-w-0 rounded-lg border border-[#D8CFC3] bg-white px-3 py-2 text-sm text-[#1A1D21] placeholder:text-[#7A808D] focus:border-[#1B3B6F] focus:outline-none"
              />
              <button
                type="submit"
                data-testid="wispr-flow-submit"
                disabled={isProcessing || !quickInput.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-[#1B3B6F] hover:bg-[#142D57] disabled:opacity-50 text-white text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Check</span>
              </button>
            </form>

            {/* Quick Any-Language Examples when no result is shown yet */}
            {!result && !isProcessing && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#525866]">
                  Try instant any-language scheme checks:
                </p>
                <div className="space-y-1.5">
                  {ANY_LANGUAGE_EXAMPLES.map((ex, i) => (
                    <button
                      key={i}
                      type="button"
                      data-testid={`wispr-example-${i}`}
                      onClick={() =>
                        void runWisprFlowRequest({
                          text: ex.text,
                          source: 'typed',
                        })
                      }
                      className="w-full text-left px-3 py-2.5 rounded-lg border border-[#E4DDD3] bg-[#FAF8F4] hover:border-[#1B3B6F] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-[#1B3B6F]">
                          {ex.label}
                        </p>
                        <p className="text-xs text-[#1A1D21] truncate mt-0.5">
                          {ex.text}
                        </p>
                      </div>
                      <ArrowRight
                        className="w-3.5 h-3.5 text-[#525866] shrink-0"
                        aria-hidden="true"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Processing Indicator */}
            {isProcessing && (
              <div className="p-4 rounded-xl bg-[#FAF8F4] border border-[#E4DDD3] flex items-center gap-3 text-sm text-[#1A1D21]">
                <span className="inline-block w-4 h-4 rounded-full border-2 border-[#C25314] border-t-transparent animate-spin shrink-0" />
                <span>
                  Cleaning dictation, detecting language, and checking verified schemes...
                </span>
              </div>
            )}

            {/* Error Banner */}
            {errorMsg && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-lg bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#912018]"
              >
                {errorMsg}
              </div>
            )}

            {/* Wispr Flow Output: Cleaned Dictation + Detected Language Guidance + Matched Schemes */}
            {result && !isProcessing && (
              <div data-testid="wispr-flow-result" className="space-y-4">
                {/* Polished Dictation Card */}
                <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#E4DDD3] space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#525866]">
                    <span className="font-medium text-[#1B3B6F]">
                      Detected: {result.detectedLanguageName}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyCleaned()}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#525866] hover:text-[#1A1D21] cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#15693E]" aria-hidden="true" />
                          <span className="text-[#15693E]">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Copy clean text</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-sm text-[#1A1D21] leading-relaxed">
                    {result.cleanedText}
                  </p>
                </div>

                {/* Spoken Guidance in User's Exact Language */}
                {result.spokenGuidance && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-editorial text-base font-semibold text-[#1A1D21]">
                        Scheme Guidance ({result.detectedLanguageName})
                      </h3>
                      <button
                        type="button"
                        onClick={() => void handleListenGuidance()}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E4DDD3] bg-white hover:bg-[#F2EFE9] text-xs font-medium text-[#1B3B6F] cursor-pointer"
                      >
                        {isSpeaking ? (
                          <>
                            <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                            <span>Stop</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{isLoadingAudio ? 'Loading...' : 'Listen'}</span>
                          </>
                        )}
                      </button>
                    </div>
                    <p className="text-sm text-[#1A1D21] leading-relaxed whitespace-pre-wrap">
                      {result.spokenGuidance}
                    </p>
                  </div>
                )}

                {/* Matched Verified Government Schemes */}
                {result.matchedSchemes.length > 0 && (
                  <div className="space-y-2.5 pt-2 border-t border-[#E4DDD3]">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#525866]">
                      Matched Verified Schemes ({result.matchedSchemes.length})
                    </h3>
                    <div className="space-y-2.5">
                      {result.matchedSchemes.map((scheme) => (
                        <div
                          key={scheme.id}
                          data-testid="wispr-matched-scheme"
                          className="p-3.5 rounded-xl border border-[#E4DDD3] bg-white space-y-2"
                        >
                          <div>
                            <p className="text-sm font-semibold text-[#1A1D21]">
                              {scheme.name}
                            </p>
                            <p className="text-xs font-medium text-[#15693E] mt-0.5">
                              {scheme.benefitHeadline}
                            </p>
                            <p className="text-[11px] text-[#525866] mt-1">
                              {scheme.ministry} · Helpline:{' '}
                              <span className="font-mono tabular-nums">
                                {scheme.helpline}
                              </span>
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#F2EFE9]">
                            <button
                              type="button"
                              onClick={() => {
                                setIsOpen(false);
                                onOpenSchemeApplication(scheme.id);
                              }}
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1B3B6F] hover:underline cursor-pointer"
                            >
                              <FileCheck className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Prepare Application</span>
                            </button>
                            {isSafeGovernmentUrl(scheme.officialPortalUrl) && (
                              <a
                                href={scheme.officialPortalUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-medium text-[#525866] hover:text-[#1A1D21]"
                              >
                                <span>{scheme.officialPortalName}</span>
                                <ExternalLink className="w-3 h-3" aria-hidden="true" />
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-1 text-xs text-[#525866]">
                  <button
                    type="button"
                    onClick={() => setResult(null)}
                    className="hover:text-[#1A1D21] underline cursor-pointer"
                  >
                    Ask another language query
                  </button>
                  <span className="font-mono text-[11px]">{result.modelUsed}</span>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Floating Compact Wispr Flow Dock Bar */}
      <div className="pointer-events-auto inline-flex items-center gap-2.5 pl-2 pr-3 py-2 rounded-full bg-[#1B3B6F] text-white shadow-xl border border-white/15">
        <button
          type="button"
          data-testid="wispr-flow-dock-mic"
          disabled={isProcessing}
          onClick={() => void handleToggleRecording()}
          aria-label={
            isRecording
              ? 'Stop Wispr Flow recording and check schemes'
              : 'Start Wispr Flow voice check in any language'
          }
          className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 disabled:opacity-60 cursor-pointer ${
            isRecording
              ? 'bg-[#B42318] text-white'
              : 'bg-[#C25314] hover:bg-[#A3430E] text-white'
          }`}
        >
          {isRecording ? (
            <Square className="w-4 h-4 fill-current" aria-hidden="true" />
          ) : (
            <Mic className="w-4 h-4" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          data-testid="wispr-flow-toggle"
          onClick={() => setIsOpen((prev) => !prev)}
          className="flex items-center gap-2.5 text-left pr-1 cursor-pointer"
        >
          <div className="leading-tight">
            <p className="text-xs font-semibold text-white flex items-center gap-1.5">
              <span>Wispr Flow</span>
              {isRecording && (
                <span className="font-mono text-[11px] text-[#F6B28B] tabular-nums">
                  {formatTimer(recordingSeconds)}
                </span>
              )}
            </p>
            <p className="text-[11px] text-white/80 whitespace-nowrap">
              {isRecording
                ? 'Listening · Tap mic to check'
                : isProcessing
                ? 'Checking schemes...'
                : 'Speak any language'}
            </p>
          </div>
          {isOpen ? (
            <ChevronDown className="w-4 h-4 text-white/80 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronUp className="w-4 h-4 text-white/80 shrink-0" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}
