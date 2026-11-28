import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Brain,
  Check,
  Copy,
  ExternalLink,
  Mic,
  MicOff,
  Printer,
  Save,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  isSafeGovernmentUrl,
  recommendGrievancePortal,
} from '../lib/ragEngine';
import {
  speakTextAloud,
  startVoiceCapture,
  stopSpeaking,
  type VoiceRecorderController,
} from '../lib/voiceClient';
import type {
  CitizenProfile,
  LanguageCode,
  StructuredComplaint,
} from '../types';

interface GrievanceViewProps {
  language: LanguageCode;
  profile: CitizenProfile;
  complaints: StructuredComplaint[];
  onSaveComplaints: (next: StructuredComplaint[]) => void;
}

const EXAMPLE_ISSUES = [
  'My PM-KISAN installment has been pending for 8 months even after completing e-KYC at the CSC center.',
  'The village Fair Price Ration shop dealer is giving 2 kg less rice per card and refusing to issue a printed receipt.',
  'The drinking water handpump near Ward 4 primary school has been broken for 3 weeks and families have no clean water.',
];

export function GrievanceView({
  language,
  profile,
  complaints,
  onSaveComplaints,
}: GrievanceViewProps) {
  const [citizenName, setCitizenName] = useState(profile.fullName || '');
  const [stateDistrict, setStateDistrict] = useState(profile.state || 'Uttar Pradesh');
  const [spokenIssue, setSpokenIssue] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [deepThinking, setDeepThinking] = useState(false);
  const [isDrafting, setIsDrafting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [paidKeyRequired, setPaidKeyRequired] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingSummary, setSpeakingSummary] = useState(false);

  // Active structured draft
  const [activeDraft, setActiveDraft] = useState<StructuredComplaint | null>(null);
  const [draftSavedNotice, setDraftSavedNotice] = useState<string | null>(null);

  const recorderRef = useRef<VoiceRecorderController | null>(null);

  useEffect(() => {
    return () => {
      recorderRef.current?.stop();
      stopSpeaking();
    };
  }, []);

  const handleToggleVoice = async () => {
    if (isListening) {
      recorderRef.current?.stop();
      setIsListening(false);
      return;
    }

    setErrorMsg(null);
    setIsListening(true);

    const controller = await startVoiceCapture({
      language,
      onFinalText: (text) => {
        setSpokenIssue((prev) => (prev ? `${prev} ${text}` : text));
      },
      onError: (msg) => setErrorMsg(msg),
      onEnd: () => {
        setIsListening(false);
        recorderRef.current = null;
      },
    });
    recorderRef.current = controller;
  };

  const handleGenerateAiDraft = async (overrideDeep?: boolean) => {
    const trimmed = spokenIssue.trim();
    if (trimmed.length < 10) {
      setErrorMsg(
        'Please speak or type at least a short sentence describing your problem (10+ characters).'
      );
      return;
    }

    const useDeep = overrideDeep !== undefined ? overrideDeep : deepThinking;
    setErrorMsg(null);
    setPaidKeyRequired(false);
    setDraftSavedNotice(null);
    setIsDrafting(true);

    try {
      const resp = await fetch('/api/complaint-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          spokenIssue: trimmed,
          citizenName: citizenName.trim() || 'Citizen Applicant',
          stateDistrict: stateDistrict.trim() || profile.state,
          language,
          deepThinking: useDeep,
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        setErrorMsg(data.error || 'Could not generate structured complaint draft.');
        setPaidKeyRequired(Boolean(data.paidKeyRequired));
        return;
      }

      const structured: StructuredComplaint = {
        id: `grv-${Date.now()}`,
        createdAt: new Date().toISOString().slice(0, 10),
        language,
        citizenName: citizenName.trim() || 'Citizen Applicant',
        stateDistrict: stateDistrict.trim() || profile.state,
        spokenIssue: trimmed,
        category: data.category || 'Public Service Grievance',
        department: data.department || 'Concerned Government Department',
        recommendedPortalName: data.recommendedPortalName,
        recommendedPortalUrl: data.recommendedPortalUrl,
        helpline: data.helpline,
        formalSubject: data.formalSubject,
        formalLetter: data.formalLetter,
        regionalSummary: data.regionalSummary,
        requiredAttachments: Array.isArray(data.requiredAttachments)
          ? data.requiredAttachments
          : [],
        submissionSteps: Array.isArray(data.submissionSteps)
          ? data.submissionSteps
          : [],
        portalRegistrationNumber: '',
        status: 'Draft Ready',
      };
      setActiveDraft(structured);
    } catch {
      setErrorMsg('Network error while connecting to VoiceSahayak drafting service.');
    } finally {
      setIsDrafting(false);
    }
  };

  // Manual deterministic template option so citizens can always build & save a formal petition directly
  const handleCreateTemplateDraft = () => {
    const trimmed = spokenIssue.trim();
    if (trimmed.length < 10) {
      setErrorMsg('Please describe your issue in at least 10 characters first.');
      return;
    }
    setErrorMsg(null);
    setDraftSavedNotice(null);

    const portal = recommendGrievancePortal(trimmed);
    const name = citizenName.trim() || 'Citizen Applicant';
    const location = stateDistrict.trim() || profile.state;

    const draft: StructuredComplaint = {
      id: `grv-${Date.now()}`,
      createdAt: new Date().toISOString().slice(0, 10),
      language,
      citizenName: name,
      stateDistrict: location,
      spokenIssue: trimmed,
      category: 'Citizen Service Grievance',
      department: portal.name,
      recommendedPortalName: portal.name,
      recommendedPortalUrl: portal.url,
      helpline: portal.helpline,
      formalSubject: `Citizen Grievance Regarding Public Service Issue — ${location}`,
      formalLetter: `To,\nThe Grievance Redressal Officer,\n${portal.name},\n${location}.\n\nSubject: Formal Grievance Request — ${location}\n\nRespected Sir/Madam,\nI, ${name}, residing in ${location}, wish to bring the following issue to your kind notice for timely redressal:\n\n"${trimmed}"\n\nI request your office to examine this matter and inform me of the action taken at the earliest.\n\nReference / Card Number (if applicable): [Add Reference ID]\n\nSincerely,\n${name}\n${location}`,
      regionalSummary: `Structured draft prepared for ${portal.name}. Review and edit the letter below, then paste it into the official portal or call helpline ${portal.helpline}.`,
      requiredAttachments: [
        'Copy of Identity / Ration / Scheme Card',
        'Relevant receipt, status screenshot, or photograph of issue',
      ],
      submissionSteps: portal.submissionSteps,
      portalRegistrationNumber: '',
      status: 'Draft Ready',
    };
    setActiveDraft(draft);
  };

  const handleSaveDraftToHistory = () => {
    if (!activeDraft) return;
    const exists = complaints.some((c) => c.id === activeDraft.id);
    const next = exists
      ? complaints.map((c) => (c.id === activeDraft.id ? activeDraft : c))
      : [activeDraft, ...complaints];
    onSaveComplaints(next);
    setDraftSavedNotice('Complaint draft saved to your Grievance Log below.');
  };

  const handleCopyLetter = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setErrorMsg('Clipboard copy was blocked; please select and copy the letter text.');
    }
  };

  const handleReadSummary = async (text: string) => {
    if (speakingSummary) {
      stopSpeaking();
      setSpeakingSummary(false);
      return;
    }
    await speakTextAloud(text, language, {
      onStart: () => setSpeakingSummary(true),
      onEnd: () => setSpeakingSummary(false),
      onError: () => setSpeakingSummary(false),
    });
  };

  const handleUpdateComplaintStatus = (
    id: string,
    status: StructuredComplaint['status']
  ) => {
    onSaveComplaints(
      complaints.map((c) => (c.id === id ? { ...c, status } : c))
    );
  };

  const handleUpdateComplaintRegNo = (id: string, regNo: string) => {
    onSaveComplaints(
      complaints.map((c) =>
        c.id === id ? { ...c, portalRegistrationNumber: regNo } : c
      )
    );
  };

  const handleDeleteComplaint = (id: string) => {
    onSaveComplaints(complaints.filter((c) => c.id !== id));
  };

  return (
    <div className="space-y-10">
      {/* Header */}
      <section className="space-y-2 pb-6 border-b border-[#E4DDD3]">
        <p className="text-xs font-medium text-[#525866]">
          Voice-to-Petition Drafting · CPGRAMS, NFSA 1967, PM-KISAN 155261 &amp; State Portals
        </p>
        <h1 className="text-3xl sm:text-4xl font-semibold text-[#1A1D21] tracking-tight">
          Complaint Registration Assistance
        </h1>
        <p className="text-base text-[#525866] max-w-3xl leading-relaxed">
          Explain your problem naturally by voice or text in your own language. VoiceSahayak structures your statement into a clear, respectful official grievance letter and guides you to the exact government portal.
        </p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Voice Statement Composer */}
        <section className="lg:col-span-5 bg-white border border-[#E4DDD3] rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-semibold text-[#1A1D21]">
              Explain Your Problem
            </h2>
            <button
              type="button"
              onClick={handleToggleVoice}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                isListening
                  ? 'bg-[#B42318] text-white'
                  : 'bg-[#C25314] hover:bg-[#A3430E] text-white'
              }`}
            >
              {isListening ? (
                <>
                  <MicOff className="w-4 h-4" aria-hidden="true" />
                  <span>Stop Recording</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" aria-hidden="true" />
                  <span>Speak Complaint</span>
                </>
              )}
            </button>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#912018] space-y-2"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
              {paidKeyRequired && (
                <button
                  type="button"
                  onClick={() => {
                    setDeepThinking(false);
                    handleGenerateAiDraft(false);
                  }}
                  className="px-3 py-1.5 rounded-md bg-[#1B3B6F] text-white text-xs font-medium cursor-pointer"
                >
                  Re-draft with Standard Mode (Gemini 4 Hydrogen)
                </button>
              )}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label
                htmlFor="grv-name"
                className="block text-sm font-medium text-[#1A1D21] mb-1.5"
              >
                Your Name
              </label>
              <input
                id="grv-name"
                type="text"
                value={citizenName}
                onChange={(e) => setCitizenName(e.target.value)}
                placeholder="e.g., Sunita Devi"
                className="w-full min-h-[44px] rounded-lg border border-[#D8CFC3] bg-white px-3.5 py-2 text-sm text-[#1A1D21]"
              />
            </div>

            <div>
              <label
                htmlFor="grv-location"
                className="block text-sm font-medium text-[#1A1D21] mb-1.5"
              >
                State, District &amp; Village / Ward
              </label>
              <input
                id="grv-location"
                type="text"
                value={stateDistrict}
                onChange={(e) => setStateDistrict(e.target.value)}
                placeholder="e.g., Bihar — Patna District, Danapur"
                className="w-full min-h-[44px] rounded-lg border border-[#D8CFC3] bg-white px-3.5 py-2 text-sm text-[#1A1D21]"
              />
            </div>

            <div>
              <label
                htmlFor="grv-statement"
                className="block text-sm font-medium text-[#1A1D21] mb-1.5"
              >
                Describe What Happened
              </label>
              <textarea
                id="grv-statement"
                rows={5}
                value={spokenIssue}
                onChange={(e) => setSpokenIssue(e.target.value)}
                placeholder="Tell us what service is delayed, where it happened, and since when..."
                className="w-full rounded-lg border border-[#D8CFC3] bg-white px-3.5 py-2.5 text-sm text-[#1A1D21] leading-relaxed"
              />
            </div>

            {/* Deep Thinking Mode option */}
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#E4DDD3]">
              <div className="flex items-center gap-2 text-xs text-[#525866]">
                <Brain className="w-4 h-4 text-[#1B3B6F] shrink-0" aria-hidden="true" />
                <span>Deep Reasoning (Gemini 4 Carbon)</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={deepThinking}
                onClick={() => setDeepThinking((prev) => !prev)}
                className={`px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-medium border whitespace-nowrap cursor-pointer ${
                  deepThinking
                    ? 'bg-[#1B3B6F] text-white border-[#1B3B6F]'
                    : 'bg-[#FAF8F4] text-[#1A1D21] border-[#E4DDD3]'
                }`}
              >
                {deepThinking ? 'On' : 'Off'}
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                disabled={isDrafting}
                onClick={() => handleGenerateAiDraft()}
                className="flex-1 py-3 px-4 min-h-[44px] rounded-lg bg-[#1B3B6F] hover:bg-[#142D57] disabled:opacity-50 text-white text-sm font-medium transition-colors cursor-pointer"
              >
                {isDrafting ? 'Structuring Grievance...' : 'Draft with AI Sahayak'}
              </button>
              <button
                type="button"
                onClick={handleCreateTemplateDraft}
                className="py-3 px-4 min-h-[44px] rounded-lg border border-[#D8CFC3] bg-[#FAF8F4] hover:bg-[#F2EFE9] text-[#1A1D21] text-sm font-medium whitespace-nowrap transition-colors cursor-pointer"
              >
                Quick Structure
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-[#E4DDD3] space-y-2">
            <p className="text-xs font-medium text-[#525866]">
              Common Citizen Issues (Tap to Fill)
            </p>
            <div className="space-y-1.5">
              {EXAMPLE_ISSUES.map((example, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSpokenIssue(example)}
                  className="w-full text-left text-xs text-[#1B3B6F] hover:underline py-1 cursor-pointer"
                >
                  “{example}”
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Right: Structured Official Draft Output */}
        <section className="lg:col-span-7 space-y-6">
          {activeDraft ? (
            <div
              data-testid="active-complaint-draft"
              className="bg-white border border-[#E4DDD3] rounded-xl p-6 space-y-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4DDD3] pb-4">
                <div className="space-y-1">
                  <p className="text-xs text-[#525866]">
                    {activeDraft.category} · {activeDraft.department}
                  </p>
                  <h2 className="text-xl font-semibold text-[#1A1D21]">
                    {activeDraft.formalSubject}
                  </h2>
                </div>
                <div className="flex items-center gap-2 no-print">
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyLetter(activeDraft.id, activeDraft.formalLetter)
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-[#E4DDD3] bg-[#FAF8F4] hover:bg-[#F2EFE9] text-xs font-medium text-[#1A1D21] cursor-pointer"
                  >
                    {copiedId === activeDraft.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#15693E]" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Copy Letter</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-[#E4DDD3] bg-[#FAF8F4] hover:bg-[#F2EFE9] text-xs font-medium text-[#1A1D21] cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Print</span>
                  </button>
                </div>
              </div>

              {/* Recommended Official Portal Box */}
              <div className="p-4 rounded-lg bg-[#F2EFE9] border border-[#E4DDD3] flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs font-medium text-[#525866]">
                    Recommended Official Grievance Portal
                  </p>
                  <p className="text-sm font-semibold text-[#1A1D21]">
                    {activeDraft.recommendedPortalName}
                  </p>
                  <p className="text-xs font-mono tabular-nums text-[#525866]">
                    Helpline: {activeDraft.helpline}
                  </p>
                </div>
                {isSafeGovernmentUrl(activeDraft.recommendedPortalUrl) && (
                  <a
                    href={activeDraft.recommendedPortalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-[#1B3B6F] hover:bg-[#142D57] text-white text-xs font-medium whitespace-nowrap"
                  >
                    <span>Open Official Portal</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>

              {/* Regional Plain-Language Confirmation + Read Aloud */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#1A1D21]">
                    Plain-Language Summary
                  </p>
                  <button
                    type="button"
                    onClick={() => handleReadSummary(activeDraft.regionalSummary)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1B3B6F] hover:underline no-print cursor-pointer"
                  >
                    {speakingSummary ? (
                      <>
                        <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                        <span>Stop Audio</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Listen Summary</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="text-sm text-[#525866] leading-relaxed">
                  {activeDraft.regionalSummary}
                </p>
              </div>

              {/* Editable Formal Letter */}
              <div>
                <label
                  htmlFor="formal-letter-editor"
                  className="block text-xs font-semibold text-[#1A1D21] mb-1.5"
                >
                  Formal Petition Draft (Editable — Ready to Paste into Portal)
                </label>
                <textarea
                  id="formal-letter-editor"
                  rows={10}
                  value={activeDraft.formalLetter}
                  onChange={(e) =>
                    setActiveDraft((prev) =>
                      prev ? { ...prev, formalLetter: e.target.value } : null
                    )
                  }
                  className="w-full rounded-lg border border-[#D8CFC3] bg-[#FAF8F4] p-4 text-sm text-[#1A1D21] leading-relaxed font-sans"
                />
              </div>

              {/* Proof Checklist & Portal Steps */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-3 border-t border-[#E4DDD3]">
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold text-[#1A1D21]">
                    Helpful Proof to Attach
                  </h3>
                  <ul className="space-y-1.5 text-xs text-[#525866]">
                    {activeDraft.requiredAttachments.map((item, i) => (
                      <li key={i}>• {item}</li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2">
                  <h3 className="text-sm font-semibold text-[#1A1D21]">
                    How to Submit Officially
                  </h3>
                  <ol className="space-y-1.5 list-decimal list-inside text-xs text-[#525866] leading-relaxed">
                    {activeDraft.submissionSteps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </div>
              </div>

              {draftSavedNotice && (
                <p role="status" className="text-xs font-medium text-[#15693E]">
                  {draftSavedNotice}
                </p>
              )}

              <div className="pt-3 border-t border-[#E4DDD3] flex justify-end no-print">
                <button
                  type="button"
                  onClick={handleSaveDraftToHistory}
                  className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-[#15693E] hover:bg-[#115431] text-white text-sm font-medium cursor-pointer"
                >
                  <Save className="w-4 h-4" aria-hidden="true" />
                  <span>Save to My Grievance Log</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-[#E4DDD3] rounded-xl p-8 space-y-3">
              <h2 className="text-xl font-semibold text-[#1A1D21]">
                Your Structured Petition Will Appear Here
              </h2>
              <p className="text-sm text-[#525866] leading-relaxed">
                Speak or type your issue on the left, then select “Draft with AI Sahayak” or “Quick Structure”. VoiceSahayak will match your problem to the right official Indian grievance portal (CPGRAMS, PM-KISAN 155261, NFSA 1967, Consumer Helpline 1915, or State Jan Sunwai) and prepare a clean, formal letter ready for submission.
              </p>
            </div>
          )}

          {/* Saved Grievance Log */}
          <div className="space-y-4">
            <h2 className="text-xl font-semibold text-[#1A1D21]">
              Saved Grievance Log ({complaints.length})
            </h2>

            {complaints.length === 0 ? (
              <p className="text-sm text-[#525866]">
                No grievance drafts saved yet.
              </p>
            ) : (
              <div className="space-y-4" data-testid="saved-complaints-list">
                {complaints.map((item) => (
                  <article
                    key={item.id}
                    className="bg-white border border-[#E4DDD3] rounded-xl p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#525866]">
                          <span className="font-semibold text-[#1B3B6F]">
                            {item.status}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{item.recommendedPortalName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{item.createdAt}</span>
                        </div>
                        <h3 className="font-editorial text-base font-semibold text-[#1A1D21]">
                          {item.formalSubject}
                        </h3>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDeleteComplaint(item.id)}
                        aria-label={`Delete saved complaint ${item.formalSubject}`}
                        className="p-2 rounded-lg text-[#525866] hover:text-[#B42318] hover:bg-[#FEF3F2] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E4DDD3]">
                      <div>
                        <label
                          htmlFor={`grv-reg-${item.id}`}
                          className="block text-xs text-[#525866] mb-1"
                        >
                          Official Portal Docket / Registration No.
                        </label>
                        <input
                          id={`grv-reg-${item.id}`}
                          type="text"
                          value={item.portalRegistrationNumber}
                          onChange={(e) =>
                            handleUpdateComplaintRegNo(item.id, e.target.value)
                          }
                          placeholder="Add CPGRAMS / Helpline Docket ID"
                          className="w-full min-h-[38px] rounded-lg border border-[#D8CFC3] bg-[#FAF8F4] px-3 py-1.5 text-xs font-mono text-[#1A1D21]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`grv-status-${item.id}`}
                          className="block text-xs text-[#525866] mb-1"
                        >
                          Redressal Status
                        </label>
                        <select
                          id={`grv-status-${item.id}`}
                          value={item.status}
                          onChange={(e) =>
                            handleUpdateComplaintStatus(
                              item.id,
                              e.target.value as StructuredComplaint['status']
                            )
                          }
                          className="w-full min-h-[38px] rounded-lg border border-[#D8CFC3] bg-[#FAF8F4] px-3 py-1.5 text-xs text-[#1A1D21]"
                        >
                          <option value="Draft Ready">Draft Ready</option>
                          <option value="Filed on Official Portal">
                            Filed on Official Portal
                          </option>
                          <option value="Escalated / Resolved">
                            Escalated / Resolved
                          </option>
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setActiveDraft(item)}
                        className="font-medium text-[#1B3B6F] hover:underline cursor-pointer"
                      >
                        Open &amp; Edit Draft
                      </button>
                      {isSafeGovernmentUrl(item.recommendedPortalUrl) && (
                        <a
                          href={item.recommendedPortalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-[#15693E] hover:underline"
                        >
                          <span>Portal ({item.helpline})</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
