import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  AudioLines,
  Brain,
  Clock,
  ExternalLink,
  FileCheck,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AppSection,
  ChatMessage,
  CitizenProfile,
  LanguageCode,
} from '../types';
import { LANGUAGES } from '../data/languages';
import { isSafeGovernmentUrl } from '../lib/ragEngine';
import { MAX_RECENT_QUERIES, type RecentQueryItem } from '../lib/recentQueries';
import {
  speakTextAloud,
  startGeminiAudioRecording,
  startVoiceCapture,
  stopSpeaking,
  type VoiceRecorderController,
} from '../lib/voiceClient';
import { SafeImage } from './SafeImage';

interface VoiceDeskViewProps {
  language: LanguageCode;
  profile: CitizenProfile;
  autoFocusTrigger: number;
  recentQueries: RecentQueryItem[];
  onAddRecentQuery: (entry: {
    text: string;
    language: LanguageCode;
    source: 'voice' | 'transcribe' | 'typed';
  }) => void;
  onRemoveRecentQuery: (id: string) => void;
  onClearRecentQueries: () => void;
  onOpenSchemeApplication: (schemeId: string) => void;
  onNavigate: (section: AppSection) => void;
}

function formatQuerySource(source: RecentQueryItem['source']): string {
  if (source === 'transcribe') return 'Gemini Audio';
  if (source === 'voice') return 'Voice';
  return 'Typed';
}

function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return 'Recent';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export function VoiceDeskView({
  language,
  profile,
  autoFocusTrigger,
  recentQueries,
  onAddRecentQuery,
  onRemoveRecentQuery,
  onClearRecentQueries,
  onOpenSchemeApplication,
  onNavigate,
}: VoiceDeskViewProps) {
  const pack = LANGUAGES[language];

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-msg',
      role: 'assistant',
      content: pack.hero.welcomeMessage,
      language,
      timestamp: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
    },
  ]);

  const [input, setInput] = useState('');
  const [inputSource, setInputSource] = useState<'voice' | 'transcribe' | 'typed'>('typed');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [deepThinking, setDeepThinking] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const [lastUserQuery, setLastUserQuery] = useState<string>('');

  const recorderRef = useRef<VoiceRecorderController | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const feedContainerRef = useRef<HTMLDivElement | null>(null);

  // Sync welcome greeting when language changes and user hasn't started chatting yet
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'welcome-msg') {
        return [
          {
            ...prev[0],
            content: LANGUAGES[language].hero.welcomeMessage,
            language,
          },
        ];
      }
      return prev;
    });
  }, [language]);

  useEffect(() => {
    if (autoFocusTrigger > 0) {
      inputRef.current?.focus();
    }
  }, [autoFocusTrigger]);

  // Only scroll inside the chat container after user starts a conversation (never scroll page on mount)
  useEffect(() => {
    if ((messages.length > 1 || isSending) && feedContainerRef.current) {
      feedContainerRef.current.scrollTo({
        top: feedContainerRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [messages.length, isSending]);

  useEffect(() => {
    if (!isRecordingAudio) {
      setRecordingSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setRecordingSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRecordingAudio]);

  useEffect(() => {
    return () => {
      recorderRef.current?.stop();
      stopSpeaking();
    };
  }, []);

  const sendMessage = async (
    textToSend: string,
    overrideDeepThinking?: boolean,
    explicitSource?: 'voice' | 'transcribe' | 'typed'
  ) => {
    const trimmed = textToSend.trim();
    if (!trimmed || isSending) return;

    const useDeep =
      overrideDeepThinking !== undefined ? overrideDeepThinking : deepThinking;
    const resolvedSource = explicitSource || inputSource;

    setVoiceNotice(null);
    setLastUserQuery(trimmed);
    onAddRecentQuery({
      text: trimmed,
      language,
      source: resolvedSource,
    });

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
      language,
      timestamp: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setInputSource('typed');
    setInterimTranscript('');
    setIsSending(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          language,
          deepThinking: useDeep,
          state: profile.state,
          history: nextHistory
            .filter((m) => !m.error)
            .slice(-6)
            .map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            content:
              data.error ||
              'Unable to complete your request right now. Please try again.',
            language,
            timestamp: new Date().toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            }),
            error: true,
            paidKeyRequired: Boolean(data.paidKeyRequired),
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `asst-${Date.now()}`,
          role: 'assistant',
          content: data.answer,
          language,
          timestamp: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
          modelUsed: data.modelUsed,
          usedThinkingMode: Boolean(data.usedThinkingMode),
          sources: Array.isArray(data.sources) ? data.sources : [],
          suggestedSchemeIds: Array.isArray(data.suggestedSchemeIds)
            ? data.suggestedSchemeIds
            : [],
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `neterr-${Date.now()}`,
          role: 'assistant',
          content:
            'Network connection interrupted while reaching VoiceSahayak. Please try sending your question again.',
          language,
          timestamp: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
          error: true,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const handleToggleMic = async () => {
    if (isRecordingAudio) {
      recorderRef.current?.stop();
      setIsRecordingAudio(false);
    }
    if (isListening) {
      recorderRef.current?.stop();
      setIsListening(false);
      return;
    }

    stopSpeaking();
    setSpeakingMessageId(null);
    setVoiceNotice(null);
    setInterimTranscript('');
    setIsListening(true);

    const controller = await startVoiceCapture({
      language,
      onInterimText: (txt) => setInterimTranscript(txt),
      onTranscribingStart: () => setIsTranscribing(true),
      onFinalText: (finalText) => {
        setIsTranscribing(false);
        setInterimTranscript('');
        if (finalText) {
          setInputSource('voice');
          setInput((prev) => (prev ? `${prev} ${finalText}` : finalText));
        }
      },
      onError: (msg) => {
        setVoiceNotice(msg);
      },
      onEnd: () => {
        setIsListening(false);
        setIsTranscribing(false);
        recorderRef.current = null;
      },
    });

    recorderRef.current = controller;
  };

  const handleToggleGeminiTranscribe = async () => {
    if (isListening) {
      recorderRef.current?.stop();
      setIsListening(false);
    }
    if (isRecordingAudio) {
      recorderRef.current?.stop();
      setIsRecordingAudio(false);
      return;
    }

    stopSpeaking();
    setSpeakingMessageId(null);
    setVoiceNotice(null);
    setInterimTranscript('');
    setIsRecordingAudio(true);

    const controller = await startGeminiAudioRecording({
      language,
      onTranscribingStart: () => {
        setIsRecordingAudio(false);
        setIsTranscribing(true);
      },
      onFinalText: (finalText) => {
        setIsTranscribing(false);
        if (finalText) {
          setInputSource('transcribe');
          setInput((prev) => (prev ? `${prev} ${finalText}` : finalText));
          inputRef.current?.focus();
        }
      },
      onError: (msg) => {
        setVoiceNotice(msg);
      },
      onEnd: () => {
        setIsRecordingAudio(false);
        setIsTranscribing(false);
        recorderRef.current = null;
      },
    });

    recorderRef.current = controller;
  };

  const handleReadAloud = async (msg: ChatMessage) => {
    if (speakingMessageId === msg.id || loadingAudioId === msg.id) {
      stopSpeaking();
      setSpeakingMessageId(null);
      setLoadingAudioId(null);
      return;
    }

    setLoadingAudioId(msg.id);
    await speakTextAloud(msg.content, msg.language, {
      onStart: () => {
        setLoadingAudioId(null);
        setSpeakingMessageId(msg.id);
      },
      onEnd: () => {
        setLoadingAudioId(null);
        setSpeakingMessageId(null);
      },
      onError: (errMsg) => {
        setLoadingAudioId(null);
        setSpeakingMessageId(null);
        setVoiceNotice(errMsg);
      },
    });
  };

  const handleResetConversation = () => {
    stopSpeaking();
    setSpeakingMessageId(null);
    setVoiceNotice(null);
    setMessages([
      {
        id: 'welcome-msg',
        role: 'assistant',
        content: pack.hero.welcomeMessage,
        language,
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
      },
    ]);
  };

  return (
    <div className="space-y-10">
      {/* Hero Split: Focal Voice Introduction + Authentic Documentary Photo */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <p className="text-xs font-medium text-[#525866] tracking-wide">
              {pack.hero.kicker}
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] leading-[1.15] font-semibold text-[#1A1D21] tracking-tight max-w-2xl">
              {pack.hero.headline}
            </h1>
            <p className="text-base sm:text-lg leading-relaxed text-[#525866] max-w-2xl">
              {pack.hero.subtitle}
            </p>
          </div>

          {/* Primary Focal Voice Control Panel */}
          <div className="bg-white border border-[#E4DDD3] rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={handleToggleMic}
                  disabled={isTranscribing}
                  aria-label={isListening ? pack.hero.micStop : pack.hero.micStart}
                  className={`w-16 h-16 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 disabled:opacity-60 cursor-pointer ${
                    isListening
                      ? 'bg-[#B42318] text-white'
                      : 'bg-[#C25314] hover:bg-[#A3430E] text-white'
                  }`}
                >
                  {isListening ? (
                    <MicOff className="w-7 h-7" aria-hidden="true" />
                  ) : (
                    <Mic className="w-7 h-7" aria-hidden="true" />
                  )}
                </button>
                <div>
                  <p className="text-base font-semibold text-[#1A1D21]">
                    {isListening
                      ? pack.hero.micListening
                      : isRecordingAudio
                      ? `Recording Audio (${Math.floor(recordingSeconds / 60)}:${String(
                          recordingSeconds % 60
                        ).padStart(2, '0')})`
                      : isTranscribing
                      ? 'Transcribing with Gemini 3.5...'
                      : pack.hero.micStart}
                  </p>
                  <p className="text-sm text-[#525866]">
                    {pack.nativeName} · {pack.speechLocale} · Speech-to-Text &amp; Read-Aloud
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 self-start sm:self-auto">
                {(isListening || isRecordingAudio) && (
                  <div
                    aria-hidden="true"
                    className="flex items-center gap-1.5 h-9 px-3 bg-[#FAF8F4] border border-[#E4DDD3] rounded-lg"
                  >
                    {[0, 1, 2, 3, 4].map((bar) => (
                      <span
                        key={bar}
                        className="w-1 h-5 rounded-full bg-[#C25314] voice-bar"
                        style={{ animationDelay: `${bar * 120}ms` }}
                      />
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  data-testid="gemini-transcribe-btn"
                  onClick={handleToggleGeminiTranscribe}
                  disabled={isTranscribing}
                  aria-pressed={isRecordingAudio}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors disabled:opacity-60 cursor-pointer ${
                    isRecordingAudio
                      ? 'bg-[#B42318] text-white border-[#B42318]'
                      : 'bg-[#FAF8F4] text-[#1A1D21] border-[#E4DDD3] hover:bg-[#F2EFE9]'
                  }`}
                >
                  {isRecordingAudio ? (
                    <>
                      <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                      <span>Stop &amp; Transcribe</span>
                    </>
                  ) : (
                    <>
                      <AudioLines className="w-3.5 h-3.5 text-[#C25314]" aria-hidden="true" />
                      <span>
                        {isTranscribing ? 'Transcribing...' : 'Record Audio (Gemini 3.5)'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Deep Thinking Mode Toggle (gemini-4-carbon, ThinkingLevel.HIGH) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-[#E4DDD3]">
              <div className="flex items-start gap-2.5">
                <Brain className="w-4 h-4 text-[#1B3B6F] mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <span className="text-sm font-medium text-[#1A1D21]">
                    {pack.hero.deepThinkingLabel}
                  </span>
                  <p className="text-xs text-[#525866]">{pack.hero.deepThinkingHint}</p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={deepThinking}
                aria-label="Toggle Deep Reasoning Mode using Gemini 4 Carbon"
                onClick={() => setDeepThinking((prev) => !prev)}
                className={`inline-flex items-center justify-center self-start sm:self-auto px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                  deepThinking
                    ? 'bg-[#1B3B6F] text-white border-[#1B3B6F]'
                    : 'bg-[#FAF8F4] text-[#1A1D21] border-[#E4DDD3] hover:bg-[#F2EFE9]'
                }`}
              >
                {deepThinking ? 'Deep Reasoning: On' : 'Standard Mode'}
              </button>
            </div>
          </div>
        </div>

        {/* Right Editorial Documentary Frame */}
        <div className="lg:col-span-5 flex flex-col">
          <div className="relative rounded-xl overflow-hidden border border-[#E4DDD3] flex-1 min-h-[260px] lg:h-full">
            <SafeImage
              src="/src/assets/images/hero_citizen_voice_1795832929040.jpg"
              alt="An Indian grandmother and her grandson smiling while speaking into a smartphone in a sunlit village courtyard"
              fallbackTitle="Voice-First Public Services for Every Household"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/45 to-transparent p-5 text-white">
              <p className="text-xs font-medium text-white/85">
                6 Regional Languages · 16 Verified Schemes · Official .gov.in Guidance
              </p>
              <p className="font-editorial text-lg font-medium mt-1">
                Speak naturally—no English typing or complex portal menus required.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Main Conversational Desk + Quick Service Shortcuts */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Conversation Transcript & Composer */}
        <div className="lg:col-span-8 bg-white border border-[#E4DDD3] rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#E4DDD3] flex items-center justify-between gap-4 bg-[#FAF8F4]">
            <div>
              <h2 className="text-lg font-semibold text-[#1A1D21]">
                Citizen Voice Conversation
              </h2>
              <p className="text-xs text-[#525866]">
                RAG-grounded in verified central &amp; state welfare portals · Active State: {profile.state}
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetConversation}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium text-[#525866] hover:text-[#1A1D21] rounded-lg hover:bg-[#F2EFE9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New Session</span>
            </button>
          </div>

          {/* Messages Feed */}
          <div
            ref={feedContainerRef}
            data-testid="chat-feed"
            className="p-5 sm:p-6 space-y-6 max-h-[540px] overflow-y-auto"
          >
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              const isSpeaking = speakingMessageId === msg.id;
              const isLoadingAudio = loadingAudioId === msg.id;

              return (
                <article
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div className="flex items-center gap-2 text-xs text-[#525866] mb-1.5">
                    <span className="font-medium text-[#1A1D21]">
                      {isUser ? 'You' : 'VoiceSahayak'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{msg.timestamp}</span>
                    {msg.modelUsed && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[11px]">
                          {msg.usedThinkingMode
                            ? 'Gemini 4 Carbon (High Thinking)'
                            : 'Gemini 4 Hydrogen'}
                        </span>
                      </>
                    )}
                  </div>

                  <div
                    className={`w-full max-w-[92%] sm:max-w-[85%] rounded-xl px-4 py-3.5 text-[15px] leading-relaxed whitespace-pre-wrap ${
                      isUser
                        ? 'bg-[#1B3B6F] text-white'
                        : msg.error
                        ? 'bg-[#FEF3F2] border border-[#FECDCA] text-[#912018]'
                        : 'bg-[#FAF8F4] border border-[#E4DDD3] text-[#1A1D21]'
                    }`}
                  >
                    {msg.content}

                    {/* One-click fallback to Standard Mode if Deep Thinking requires paid key */}
                    {msg.paidKeyRequired && lastUserQuery && (
                      <div className="mt-3 pt-3 border-t border-[#FECDCA]">
                        <button
                          type="button"
                          onClick={() => {
                            setDeepThinking(false);
                            sendMessage(lastUserQuery, false);
                          }}
                          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#1B3B6F] hover:bg-[#142D57] text-white text-xs font-medium cursor-pointer"
                        >
                          <span>Re-run with Standard Mode (Gemini 4 Hydrogen)</span>
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Assistant Audio & Verified RAG Sources Bar */}
                  {!isUser && !msg.error && (
                    <div className="mt-2.5 w-full max-w-[92%] sm:max-w-[85%] space-y-2.5">
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => handleReadAloud(msg)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-[#E4DDD3] bg-white hover:bg-[#F2EFE9] text-xs font-medium text-[#1B3B6F] transition-colors cursor-pointer"
                        >
                          {isSpeaking ? (
                            <>
                              <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                              <span>{pack.labels.stopAudio}</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>
                                {isLoadingAudio
                                  ? pack.labels.loadingAudio
                                  : pack.labels.listenAnswer}
                              </span>
                            </>
                          )}
                        </button>

                        {msg.suggestedSchemeIds && msg.suggestedSchemeIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenSchemeApplication(msg.suggestedSchemeIds![0])
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium text-[#15693E] hover:bg-[#F2EFE9] transition-colors cursor-pointer"
                          >
                            <FileCheck className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{pack.labels.prepareApp}</span>
                          </button>
                        )}
                      </div>

                      {msg.sources && msg.sources.length > 0 && (
                        <div className="pt-2 border-t border-[#E4DDD3]/70">
                          <p className="text-xs font-medium text-[#525866] mb-1.5">
                            {pack.labels.verifiedSources}:
                          </p>
                          <div className="space-y-1">
                            {msg.sources.map((src) => (
                              <div
                                key={src.id}
                                className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#525866]"
                              >
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-medium text-[#1A1D21]">
                                    {src.shortName}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>{src.ministry}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums">
                                    {pack.labels.helpline}: {src.helpline}
                                  </span>
                                </div>
                                {isSafeGovernmentUrl(src.officialPortalUrl) && (
                                  <a
                                    href={src.officialPortalUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[#1B3B6F] hover:underline font-medium shrink-0"
                                  >
                                    <span>{src.officialPortalName}</span>
                                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                                  </a>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}

            {isSending && (
              <div className="flex items-center gap-3 text-sm text-[#525866] py-2">
                <span className="inline-block w-4 h-4 rounded-full border-2 border-[#1B3B6F] border-t-transparent animate-spin" />
                <span>
                  {deepThinking
                    ? 'Analyzing verified schemes with Gemini 4 Carbon (High Thinking)...'
                    : 'Retrieving verified government sources and preparing spoken guidance...'}
                </span>
              </div>
            )}
          </div>

          {/* Voice Notice */}
          {voiceNotice && (
            <div
              role="status"
              className="mx-5 mb-3 px-3.5 py-2.5 rounded-lg bg-[#FDF4ED] border border-[#F3D2BC] text-xs text-[#8C3B0C]"
            >
              {voiceNotice}
            </div>
          )}

          {/* Live Interim Speech Preview */}
          {interimTranscript && (
            <div className="mx-5 mb-2 px-3.5 py-2 rounded-lg bg-[#F2EFE9] text-sm text-[#1A1D21] italic">
              “{interimTranscript}”
            </div>
          )}

          {/* Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="p-4 border-t border-[#E4DDD3] bg-[#FAF8F4] flex flex-col sm:flex-row gap-3"
          >
            <label htmlFor="voice-desk-input" className="sr-only">
              Ask VoiceSahayak a question
            </label>
            <textarea
              id="voice-desk-input"
              ref={inputRef}
              rows={2}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                if (!e.target.value.trim()) {
                  setInputSource('typed');
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage(input);
                }
              }}
              placeholder={pack.hero.inputPlaceholder}
              className="flex-1 resize-none rounded-lg border border-[#D8CFC3] bg-white px-3.5 py-2.5 text-sm text-[#1A1D21] placeholder:text-[#7A808D] focus:border-[#1B3B6F] focus:outline-none"
            />
            <div className="flex sm:flex-col gap-2 shrink-0">
              <button
                type="submit"
                disabled={isSending || !input.trim()}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-[#1B3B6F] hover:bg-[#142D57] disabled:opacity-50 text-white text-sm font-medium whitespace-nowrap transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>{pack.hero.sendButton}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Right Column: Recent Queries, Sample Spoken Prompts & Direct Service Handoffs */}
        <aside className="lg:col-span-4 space-y-6">
          {/* Local Storage-Backed Recent Queries (Last 5 Intents) */}
          <section
            aria-label="Recent Queries"
            data-testid="recent-queries-section"
            className="bg-white border border-[#E4DDD3] rounded-xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#1B3B6F] shrink-0" aria-hidden="true" />
                <h3 className="font-editorial text-lg font-semibold text-[#1A1D21]">
                  Recent Queries
                </h3>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs font-mono tabular-nums text-[#525866]">
                  {recentQueries.length}/{MAX_RECENT_QUERIES}
                </span>
                {recentQueries.length > 0 && (
                  <button
                    type="button"
                    data-testid="clear-recent-queries-btn"
                    onClick={onClearRecentQueries}
                    className="text-xs font-medium text-[#525866] hover:text-[#B42318] transition-colors cursor-pointer"
                  >
                    Clear all
                  </button>
                )}
              </div>
            </div>

            {recentQueries.length === 0 ? (
              <p className="text-xs leading-relaxed text-[#525866] pt-1">
                Your last five voice or search queries are saved on this device so you can re-ask them in one tap.
              </p>
            ) : (
              <div className="divide-y divide-[#E4DDD3]">
                {recentQueries.map((item) => (
                  <div
                    key={item.id}
                    data-testid="recent-query-item"
                    className="py-2.5 first:pt-1 last:pb-1 flex items-start justify-between gap-2"
                  >
                    <button
                      type="button"
                      disabled={isSending}
                      onClick={() => sendMessage(item.text, undefined, item.source)}
                      className="flex-1 min-w-0 text-left group cursor-pointer disabled:opacity-50"
                    >
                      <p className="text-sm text-[#1A1D21] group-hover:text-[#1B3B6F] transition-colors line-clamp-2">
                        {item.text}
                      </p>
                      <p className="text-[11px] text-[#525866] mt-0.5 tabular-nums">
                        {formatQuerySource(item.source)} · {item.language.toUpperCase()} · {formatRelativeTime(item.createdAt)}
                      </p>
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove recent query: ${item.text}`}
                      onClick={() => onRemoveRecentQuery(item.id)}
                      className="p-1.5 rounded-md text-[#7A808D] hover:text-[#B42318] hover:bg-[#FAF8F4] transition-colors shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="bg-white border border-[#E4DDD3] rounded-xl p-5 space-y-3">
            <h3 className="font-editorial text-lg font-semibold text-[#1A1D21]">
              {pack.hero.samplePromptsHeading}
            </h3>
            <div className="divide-y divide-[#E4DDD3]">
              {pack.hero.samplePrompts.map((promptText, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => sendMessage(promptText, undefined, 'voice')}
                  className="w-full text-left py-3 first:pt-1 last:pb-1 text-sm text-[#1A1D21] hover:text-[#1B3B6F] transition-colors flex items-start justify-between gap-3 cursor-pointer"
                >
                  <span>{promptText}</span>
                  <ArrowRight className="w-4 h-4 text-[#525866] shrink-0 mt-0.5" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>

          <div className="bg-[#F2EFE9] border border-[#E4DDD3] rounded-xl p-5 space-y-4">
            <h3 className="font-editorial text-lg font-semibold text-[#1A1D21]">
              Direct Citizen Workflows
            </h3>
            <div className="space-y-2.5">
              <button
                type="button"
                aria-label="Open Personalized Eligibility Checker"
                onClick={() => onNavigate('eligibility')}
                className="w-full text-left px-4 py-3 min-h-[44px] rounded-lg bg-white border border-[#E4DDD3] hover:border-[#1B3B6F] transition-colors flex items-center justify-between gap-3 cursor-pointer"
              >
                <div>
                  <p className="text-sm font-semibold text-[#1A1D21]">
                    01. Personalized Eligibility Checker
                  </p>
                  <p className="text-xs text-[#525866]">
                    Match schemes by state, occupation &amp; annual income
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-[#1B3B6F] shrink-0" aria-hidden="true" />
              </button>

              <button
                type="button"
                aria-label="Open Application Packet and Portal Status Tracking"
                onClick={() => onNavigate('applications')}
                className="w-full text-left px-4 py-3 min-h-[44px] rounded-lg bg-white border border-[#E4DDD3] hover:border-[#1B3B6F] transition-colors flex items-center justify-between gap-3 cursor-pointer"
              >
                <div>
                  <p className="text-sm font-semibold text-[#1A1D21]">
                    02. Application Packet &amp; Portal Status
                  </p>
                  <p className="text-xs text-[#525866]">
                    Document checklists &amp; step-by-step tracking guides
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-[#1B3B6F] shrink-0" aria-hidden="true" />
              </button>

              <button
                type="button"
                aria-label="Open Complaint Registration Draft"
                onClick={() => onNavigate('grievances')}
                className="w-full text-left px-4 py-3 min-h-[44px] rounded-lg bg-white border border-[#E4DDD3] hover:border-[#1B3B6F] transition-colors flex items-center justify-between gap-3 cursor-pointer"
              >
                <div>
                  <p className="text-sm font-semibold text-[#1A1D21]">
                    03. Complaint Registration Draft
                  </p>
                  <p className="text-xs text-[#525866]">
                    Convert spoken issues into CPGRAMS / helpline petitions
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-[#1B3B6F] shrink-0" aria-hidden="true" />
              </button>
            </div>
          </div>
        </aside>
      </section>
    </div>
  );
}
