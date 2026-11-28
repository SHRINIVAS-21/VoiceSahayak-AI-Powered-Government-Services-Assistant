import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Mic,
  MicOff,
  Printer,
  Save,
  Trash2,
  Volume2,
  Square,
} from 'lucide-react';
import {
  GOVERNMENT_SCHEMES,
  INDIAN_STATES,
  TRACKING_PORTAL_GUIDES,
} from '../data/schemes';
import { isSafeGovernmentUrl } from '../lib/ragEngine';
import {
  speakTextAloud,
  startVoiceCapture,
  stopSpeaking,
  type VoiceRecorderController,
} from '../lib/voiceClient';
import type {
  ApplicationStatus,
  CitizenProfile,
  LanguageCode,
  SavedApplication,
} from '../types';

interface ApplicationsViewProps {
  language: LanguageCode;
  profile: CitizenProfile;
  initialSchemeId: string | null;
  activeSubTab?: 'prepare' | 'track';
  onSubTabChange?: (tab: 'prepare' | 'track') => void;
  applications: SavedApplication[];
  onSaveApplications: (next: SavedApplication[]) => void;
}

const STATUS_OPTIONS: ApplicationStatus[] = [
  'Draft Prepared',
  'Documents Ready',
  'Submitted at Portal / CSC',
  'Under Official Review',
  'Approved / Benefit Active',
];

export function ApplicationsView({
  language,
  profile,
  initialSchemeId,
  activeSubTab,
  onSubTabChange,
  applications,
  onSaveApplications,
}: ApplicationsViewProps) {
  const [subTab, setSubTab] = useState<'prepare' | 'track'>(
    activeSubTab ?? 'prepare'
  );
  const [selectedSchemeId, setSelectedSchemeId] = useState<string>(
    initialSchemeId || GOVERNMENT_SCHEMES[0].id
  );

  // Guided Application Form State (privacy-first: only last 4 digits stored locally)
  const [applicantName, setApplicantName] = useState(profile.fullName || '');
  const [state, setState] = useState(profile.state || 'Uttar Pradesh');
  const [districtVillage, setDistrictVillage] = useState('');
  const [mobileLast4, setMobileLast4] = useState('');
  const [aadhaarLast4, setAadhaarLast4] = useState('');
  const [bankDbtSeeded, setBankDbtSeeded] = useState(true);
  const [portalReferenceId, setPortalReferenceId] = useState('');
  const [notes, setNotes] = useState('');
  const [checkedDocIds, setCheckedDocIds] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  // Voice dictation for fields
  const [dictatingField, setDictatingField] = useState<string | null>(null);
  const recorderRef = useRef<VoiceRecorderController | null>(null);

  // Official Tracking Guide selection
  const [selectedGuideId, setSelectedGuideId] = useState<string>(
    TRACKING_PORTAL_GUIDES[0].id
  );
  const [speakingGuide, setSpeakingGuide] = useState(false);

  const handleSelectSubTab = (next: 'prepare' | 'track') => {
    setSubTab(next);
    onSubTabChange?.(next);
  };

  useEffect(() => {
    if (activeSubTab) {
      setSubTab(activeSubTab);
    }
  }, [activeSubTab]);

  useEffect(() => {
    if (initialSchemeId) {
      setSelectedSchemeId(initialSchemeId);
      if (activeSubTab !== 'track') {
        setSubTab('prepare');
        onSubTabChange?.('prepare');
      }
      setCheckedDocIds([]);
      setSaveMessage(null);
    }
  }, [initialSchemeId]);

  useEffect(() => {
    return () => {
      recorderRef.current?.stop();
      stopSpeaking();
    };
  }, []);

  const activeScheme = useMemo(
    () =>
      GOVERNMENT_SCHEMES.find((s) => s.id === selectedSchemeId) ||
      GOVERNMENT_SCHEMES[0],
    [selectedSchemeId]
  );

  const activeGuide = useMemo(
    () =>
      TRACKING_PORTAL_GUIDES.find((g) => g.id === selectedGuideId) ||
      TRACKING_PORTAL_GUIDES[0],
    [selectedGuideId]
  );

  const toggleDocument = (docId: string) => {
    setCheckedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const handleVoiceDictate = async (
    field: 'applicantName' | 'districtVillage' | 'notes'
  ) => {
    if (dictatingField === field) {
      recorderRef.current?.stop();
      setDictatingField(null);
      return;
    }

    recorderRef.current?.stop();
    setDictatingField(field);
    setFormError(null);

    const controller = await startVoiceCapture({
      language,
      onFinalText: (text) => {
        if (field === 'applicantName') setApplicantName(text);
        if (field === 'districtVillage') setDistrictVillage(text);
        if (field === 'notes') setNotes((prev) => (prev ? `${prev} ${text}` : text));
      },
      onError: (err) => setFormError(err),
      onEnd: () => {
        setDictatingField(null);
        recorderRef.current = null;
      },
    });
    recorderRef.current = controller;
  };

  const handleSaveDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (!applicantName.trim() || applicantName.trim().length < 2) {
      setFormError('Please enter or dictate the applicant’s full name.');
      return;
    }
    if (!districtVillage.trim()) {
      setFormError('Please enter your District and Village / Ward name.');
      return;
    }

    setFormError(null);
    const allDocsReady =
      checkedDocIds.length >= activeScheme.documents.filter((d) => d.required).length;

    const newRecord: SavedApplication = {
      id: `app-${Date.now()}`,
      schemeId: activeScheme.id,
      schemeName: activeScheme.name,
      officialPortalName: activeScheme.officialPortalName,
      officialPortalUrl: activeScheme.officialPortalUrl,
      applicantName: applicantName.trim(),
      state,
      districtVillage: districtVillage.trim(),
      mobileLast4: mobileLast4.replace(/\D/g, '').slice(-4),
      aadhaarLast4: aadhaarLast4.replace(/\D/g, '').slice(-4),
      bankDbtSeeded,
      checkedDocumentIds: checkedDocIds,
      totalDocuments: activeScheme.documents.length,
      portalReferenceId: portalReferenceId.trim(),
      status: portalReferenceId.trim()
        ? 'Submitted at Portal / CSC'
        : allDocsReady
        ? 'Documents Ready'
        : 'Draft Prepared',
      notes: notes.trim(),
      updatedAt: new Date().toISOString().slice(0, 10),
    };

    onSaveApplications([newRecord, ...applications]);
    setSaveMessage(
      `Saved application packet for ${activeScheme.shortName}. You can now track its status in the Tracker tab or print it for your nearest CSC.`
    );
  };

  const handleUpdateSavedStatus = (id: string, status: ApplicationStatus) => {
    onSaveApplications(
      applications.map((item) =>
        item.id === id
          ? { ...item, status, updatedAt: new Date().toISOString().slice(0, 10) }
          : item
      )
    );
  };

  const handleUpdateReferenceId = (id: string, refId: string) => {
    onSaveApplications(
      applications.map((item) =>
        item.id === id
          ? {
              ...item,
              portalReferenceId: refId,
              updatedAt: new Date().toISOString().slice(0, 10),
            }
          : item
      )
    );
  };

  const handleDeleteApplication = (id: string) => {
    onSaveApplications(applications.filter((item) => item.id !== id));
  };

  const handleReadTrackingGuide = async () => {
    if (speakingGuide) {
      stopSpeaking();
      setSpeakingGuide(false);
      return;
    }
    const narration = `How to track ${activeGuide.portalName}. You will need: ${activeGuide.identifierNeeded}. Steps: ${activeGuide.lookupSteps.join(' ')} Official helpline is ${activeGuide.helpline}.`;
    await speakTextAloud(narration, language, {
      onStart: () => setSpeakingGuide(true),
      onEnd: () => setSpeakingGuide(false),
      onError: () => setSpeakingGuide(false),
    });
  };

  const readyCount = checkedDocIds.length;
  const totalDocs = activeScheme.documents.length;

  return (
    <div className="space-y-8">
      {/* Section Header + Segmented Workspace Switch */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-[#E4DDD3]">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-medium text-[#525866]">
            Voice-Assisted Preparation &amp; Official Portal Tracking
          </p>
          <h1 className="text-3xl sm:text-4xl font-semibold text-[#1A1D21] tracking-tight">
            Applications, Documents &amp; Status Tracking
          </h1>
          <p className="text-base text-[#525866] leading-relaxed">
            Prepare an accurate pre-application packet with verified document checklists before visiting a Common Service Centre (CSC), and track official portal statuses step by step.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Application workspace mode"
          className="inline-flex items-center gap-1 p-1 bg-[#F2EFE9] rounded-lg self-start shrink-0 no-print"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'prepare'}
            onClick={() => handleSelectSubTab('prepare')}
            className={`px-4 py-2.5 min-h-[40px] text-sm font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
              subTab === 'prepare'
                ? 'bg-white text-[#1B3B6F] shadow-xs'
                : 'text-[#525866] hover:text-[#1A1D21]'
            }`}
          >
            Guided Application &amp; Docs
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'track'}
            onClick={() => handleSelectSubTab('track')}
            className={`px-4 py-2.5 min-h-[40px] text-sm font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
              subTab === 'track'
                ? 'bg-white text-[#1B3B6F] shadow-xs'
                : 'text-[#525866] hover:text-[#1A1D21]'
            }`}
          >
            Track Status ({applications.length})
          </button>
        </div>
      </section>

      {subTab === 'prepare' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Voice-Guided Citizen Application Form */}
          <form
            onSubmit={handleSaveDraft}
            noValidate
            className="lg:col-span-7 bg-white border border-[#E4DDD3] rounded-xl p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold text-[#1A1D21]">
                Pre-Application Packet Builder
              </h2>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-[#E4DDD3] bg-[#FAF8F4] hover:bg-[#F2EFE9] text-xs font-medium text-[#1A1D21] no-print cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Print Packet</span>
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#912018]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            {saveMessage && (
              <div
                role="status"
                className="flex items-start justify-between gap-3 p-3.5 rounded-lg bg-[#ECFDF3] border border-[#ABEFC6] text-xs text-[#067647]"
              >
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{saveMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSubTab('track')}
                  className="font-semibold underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open Tracker
                </button>
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="app-scheme-select"
                  className="block text-sm font-medium text-[#1A1D21] mb-1.5"
                >
                  Select Government Scheme
                </label>
                <select
                  id="app-scheme-select"
                  value={selectedSchemeId}
                  onChange={(e) => {
                    setSelectedSchemeId(e.target.value);
                    setCheckedDocIds([]);
                    setSaveMessage(null);
                  }}
                  className="w-full min-h-[44px] rounded-lg border border-[#D8CFC3] bg-white px-3.5 py-2 text-sm text-[#1A1D21]"
                >
                  {GOVERNMENT_SCHEMES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.shortName} — {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="app-full-name"
                    className="text-sm font-medium text-[#1A1D21]"
                  >
                    Applicant Full Name (as on Aadhaar)
                  </label>
                  <button
                    type="button"
                    onClick={() => handleVoiceDictate('applicantName')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#C25314] hover:underline no-print cursor-pointer"
                  >
                    {dictatingField === 'applicantName' ? (
                      <>
                        <MicOff className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Stop Dictation</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Speak Name</span>
                      </>
                    )}
                  </button>
                </div>
                <input
                  id="app-full-name"
                  type="text"
                  value={applicantName}
                  onChange={(e) => setApplicantName(e.target.value)}
                  placeholder="e.g., Ramesh Kumar Verma"
                  className="w-full min-h-[44px] rounded-lg border border-[#D8CFC3] bg-white px-3.5 py-2 text-sm text-[#1A1D21]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="app-state"
                    className="block text-sm font-medium text-[#1A1D21] mb-1.5"
                  >
                    State / UT
                  </label>
                  <select
                    id="app-state"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    className="w-full min-h-[44px] rounded-lg border border-[#D8CFC3] bg-white px-3.5 py-2 text-sm text-[#1A1D21]"
                  >
                    {INDIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="app-district"
                      className="text-sm font-medium text-[#1A1D21]"
                    >
                      District &amp; Village / Ward
                    </label>
                    <button
                      type="button"
                      onClick={() => handleVoiceDictate('districtVillage')}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#C25314] hover:underline no-print cursor-pointer"
                    >
                      <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{dictatingField === 'districtVillage' ? 'Stop' : 'Speak'}</span>
                    </button>
                  </div>
                  <input
                    id="app-district"
                    type="text"
                    value={districtVillage}
                    onChange={(e) => setDistrictVillage(e.target.value)}
                    placeholder="e.g., Barabanki, Rampur Village"
                    className="w-full min-h-[44px] rounded-lg border border-[#D8CFC3] bg-white px-3.5 py-2 text-sm text-[#1A1D21]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="app-mobile-last4"
                    className="block text-sm font-medium text-[#1A1D21] mb-1.5"
                  >
                    Mobile Last 4 Digits (Optional)
                  </label>
                  <input
                    id="app-mobile-last4"
                    type="text"
                    maxLength={4}
                    inputMode="numeric"
                    value={mobileLast4}
                    onChange={(e) => setMobileLast4(e.target.value.replace(/\D/g, ''))}
                    placeholder="4821"
                    className="w-full min-h-[44px] rounded-lg border border-[#D8CFC3] bg-white px-3.5 py-2 text-sm font-mono tabular-nums text-[#1A1D21]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="app-aadhaar-last4"
                    className="block text-sm font-medium text-[#1A1D21] mb-1.5"
                  >
                    Aadhaar Last 4 Digits Only (Privacy Safe)
                  </label>
                  <input
                    id="app-aadhaar-last4"
                    type="text"
                    maxLength={4}
                    inputMode="numeric"
                    value={aadhaarLast4}
                    onChange={(e) => setAadhaarLast4(e.target.value.replace(/\D/g, ''))}
                    placeholder="7390"
                    className="w-full min-h-[44px] rounded-lg border border-[#D8CFC3] bg-white px-3.5 py-2 text-sm font-mono tabular-nums text-[#1A1D21]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="app-portal-ref"
                  className="block text-sm font-medium text-[#1A1D21] mb-1.5"
                >
                  Official Portal Reference / Registration ID (if already submitted)
                </label>
                <input
                  id="app-portal-ref"
                  type="text"
                  value={portalReferenceId}
                  onChange={(e) => setPortalReferenceId(e.target.value)}
                  placeholder="Optional — add after filing at portal or CSC"
                  className="w-full min-h-[44px] rounded-lg border border-[#D8CFC3] bg-white px-3.5 py-2 text-sm font-mono text-[#1A1D21]"
                />
              </div>

              <label className="flex items-center gap-3 text-sm text-[#1A1D21] cursor-pointer py-1">
                <input
                  type="checkbox"
                  checked={bankDbtSeeded}
                  onChange={(e) => setBankDbtSeeded(e.target.checked)}
                  className="w-4 h-4 accent-[#1B3B6F]"
                />
                <span>
                  My bank account is linked to Aadhaar (NPCI DBT enabled)
                </span>
              </label>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="app-notes"
                    className="text-sm font-medium text-[#1A1D21]"
                  >
                    Notes for CSC / Village Officer
                  </label>
                  <button
                    type="button"
                    onClick={() => handleVoiceDictate('notes')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#C25314] hover:underline no-print cursor-pointer"
                  >
                    <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{dictatingField === 'notes' ? 'Stop' : 'Speak Note'}</span>
                  </button>
                </div>
                <textarea
                  id="app-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Any special reminders (e.g., need help updating mobile number on Aadhaar first)..."
                  className="w-full rounded-lg border border-[#D8CFC3] bg-white px-3.5 py-2 text-sm text-[#1A1D21]"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-[#E4DDD3] flex flex-wrap items-center justify-between gap-4 no-print">
              <p className="text-xs text-[#525866]">
                Never enter full 12-digit Aadhaar or OTPs on third-party sites. Submit only on official <span className="font-mono">.gov.in</span> portals.
              </p>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-[#1B3B6F] hover:bg-[#142D57] text-white text-sm font-medium whitespace-nowrap cursor-pointer"
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                <span>Save Application Packet</span>
              </button>
            </div>
          </form>

          {/* Right: Interactive Document Readiness Checklist & Official Steps */}
          <aside className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-[#E4DDD3] rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-semibold text-[#1A1D21]">
                    Document Checklist
                  </h2>
                  <p className="text-xs text-[#525866] mt-0.5">
                    {activeScheme.shortName} · Official Requirements
                  </p>
                </div>
                <span className="font-mono text-sm font-semibold text-[#1B3B6F] tabular-nums">
                  {readyCount} / {totalDocs} Ready
                </span>
              </div>

              {/* Clean Progress Bar */}
              <div
                role="progressbar"
                aria-valuenow={readyCount}
                aria-valuemin={0}
                aria-valuemax={totalDocs}
                aria-label="Document readiness progress"
                className="w-full h-2 rounded-full bg-[#F2EFE9] overflow-hidden"
              >
                <div
                  className="h-full bg-[#15693E] transition-all duration-200"
                  style={{
                    width: `${totalDocs > 0 ? Math.round((readyCount / totalDocs) * 100) : 0}%`,
                  }}
                />
              </div>

              <div className="divide-y divide-[#E4DDD3]">
                {activeScheme.documents.map((doc) => {
                  const checked = checkedDocIds.includes(doc.id);
                  return (
                    <label
                      key={doc.id}
                      className="flex items-start gap-3 py-3.5 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDocument(doc.id)}
                        className="w-4 h-4 mt-1 accent-[#15693E] shrink-0"
                      />
                      <div className="space-y-0.5">
                        <p
                          className={`text-sm font-medium ${
                            checked
                              ? 'line-through text-[#525866]'
                              : 'text-[#1A1D21]'
                          }`}
                        >
                          {doc.name}
                        </p>
                        <p className="text-xs text-[#525866]">
                          {doc.required ? 'Mandatory' : 'Optional'} · Obtain from:{' '}
                          {doc.whereToGet}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="bg-[#F2EFE9] border border-[#E4DDD3] rounded-xl p-6 space-y-4">
              <h3 className="font-editorial text-lg font-semibold text-[#1A1D21]">
                Official Submission Steps
              </h3>
              <ol className="space-y-2 list-decimal list-inside text-sm text-[#1A1D21] leading-relaxed">
                {activeScheme.applicationSteps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>

              <div className="pt-3 border-t border-[#E4DDD3] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono tabular-nums text-[#525866]">
                  Helpline: {activeScheme.helpline}
                </span>
                {isSafeGovernmentUrl(activeScheme.officialPortalUrl) && (
                  <a
                    href={activeScheme.officialPortalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-semibold text-[#1B3B6F] hover:underline"
                  >
                    <span>Open {activeScheme.officialPortalName}</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>
          </aside>
        </div>
      ) : (
        /* TAB 2: Saved Applications Tracker + Official Portal Status Guide */
        <div className="space-y-10">
          {/* Saved Applications List */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-semibold text-[#1A1D21]">
                  My Saved Application Packets
                </h2>
                <p className="text-sm text-[#525866]">
                  Keep your portal registration numbers and milestone statuses organized in one place.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubTab('prepare')}
                className="px-4 py-2 min-h-[40px] rounded-lg bg-[#1B3B6F] hover:bg-[#142D57] text-white text-xs font-medium whitespace-nowrap cursor-pointer"
              >
                Prepare Another Application
              </button>
            </div>

            {applications.length === 0 ? (
              <div className="bg-white border border-[#E4DDD3] rounded-xl p-10 text-center space-y-3">
                <p className="font-editorial text-xl font-semibold text-[#1A1D21]">
                  No saved applications yet
                </p>
                <p className="text-sm text-[#525866]">
                  Use the Guided Application builder to prepare a document checklist and save your first scheme packet.
                </p>
                <button
                  type="button"
                  onClick={() => setSubTab('prepare')}
                  className="px-4 py-2 min-h-[40px] rounded-lg bg-[#1B3B6F] text-white text-sm font-medium cursor-pointer"
                >
                  Start First Application Packet
                </button>
              </div>
            ) : (
              <div className="space-y-4" data-testid="saved-applications-list">
                {applications.map((app) => (
                  <article
                    key={app.id}
                    className="bg-white border border-[#E4DDD3] rounded-xl p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#525866]">
                          <span className="font-semibold text-[#15693E]">
                            {app.status}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{app.applicantName}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {app.districtVillage}, {app.state}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            Docs {app.checkedDocumentIds.length}/{app.totalDocuments}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            Updated {app.updatedAt}
                          </span>
                        </div>
                        <h3 className="font-editorial text-lg font-semibold text-[#1A1D21]">
                          {app.schemeName}
                        </h3>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDeleteApplication(app.id)}
                        aria-label={`Remove saved application for ${app.schemeName}`}
                        className="p-2 rounded-lg text-[#525866] hover:text-[#B42318] hover:bg-[#FEF3F2] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-[#E4DDD3]">
                      <div>
                        <label
                          htmlFor={`ref-${app.id}`}
                          className="block text-xs font-medium text-[#525866] mb-1"
                        >
                          Official Portal Reference / Registration Number
                        </label>
                        <input
                          id={`ref-${app.id}`}
                          type="text"
                          value={app.portalReferenceId}
                          onChange={(e) =>
                            handleUpdateReferenceId(app.id, e.target.value)
                          }
                          placeholder="Paste portal reference ID here"
                          className="w-full min-h-[40px] rounded-lg border border-[#D8CFC3] bg-[#FAF8F4] px-3 py-1.5 text-sm font-mono text-[#1A1D21]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`status-${app.id}`}
                          className="block text-xs font-medium text-[#525866] mb-1"
                        >
                          Application Milestone Status
                        </label>
                        <select
                          id={`status-${app.id}`}
                          value={app.status}
                          onChange={(e) =>
                            handleUpdateSavedStatus(
                              app.id,
                              e.target.value as ApplicationStatus
                            )
                          }
                          className="w-full min-h-[40px] rounded-lg border border-[#D8CFC3] bg-[#FAF8F4] px-3 py-1.5 text-sm text-[#1A1D21]"
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#525866]">
                      <span>{app.notes || 'Ready for verification at official portal or CSC.'}</span>
                      {isSafeGovernmentUrl(app.officialPortalUrl) && (
                        <a
                          href={app.officialPortalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 font-medium text-[#1B3B6F] hover:underline"
                        >
                          <span>Check on {app.officialPortalName}</span>
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Official Portal Tracking Guidance & Status Decoder */}
          <section className="pt-8 border-t border-[#E4DDD3] space-y-6">
            <div className="space-y-1.5">
              <h2 className="text-2xl font-semibold text-[#1A1D21]">
                Official Portal Tracking Guide &amp; Status Decoder
              </h2>
              <p className="text-sm text-[#525866] max-w-3xl">
                Select a government portal below to understand exactly how to look up your official status and what common portal messages mean in plain language.
              </p>
            </div>

            <div
              role="group"
              aria-label="Choose official tracking portal guide"
              className="flex flex-wrap items-center gap-1.5"
            >
              {TRACKING_PORTAL_GUIDES.map((guide) => {
                const active = guide.id === activeGuide.id;
                return (
                  <button
                    key={guide.id}
                    type="button"
                    onClick={() => {
                      stopSpeaking();
                      setSpeakingGuide(false);
                      setSelectedGuideId(guide.id);
                    }}
                    aria-pressed={active}
                    className={`px-3.5 py-2 min-h-[38px] text-xs font-medium rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1B3B6F] text-white'
                        : 'bg-[#F2EFE9] text-[#1A1D21] hover:bg-[#E7E1D7]'
                    }`}
                  >
                    {guide.portalName}
                  </button>
                );
              })}
            </div>

            <div className="bg-white border border-[#E4DDD3] rounded-xl p-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4DDD3] pb-4">
                <div className="space-y-1">
                  <p className="text-xs text-[#525866]">
                    {activeGuide.schemeGroup} · Helpline{' '}
                    <span className="font-mono tabular-nums">{activeGuide.helpline}</span>
                  </p>
                  <h3 className="font-editorial text-2xl font-semibold text-[#1A1D21]">
                    {activeGuide.portalName}
                  </h3>
                  <p className="text-xs text-[#525866]">
                    <span className="font-semibold text-[#1A1D21]">What you need handy: </span>
                    {activeGuide.identifierNeeded}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleReadTrackingGuide}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg border border-[#E4DDD3] bg-[#FAF8F4] hover:bg-[#F2EFE9] text-xs font-medium text-[#1B3B6F] cursor-pointer"
                  >
                    {speakingGuide ? (
                      <>
                        <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                        <span>Stop Audio</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Listen to Steps</span>
                      </>
                    )}
                  </button>
                  {isSafeGovernmentUrl(activeGuide.officialUrl) && (
                    <a
                      href={activeGuide.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-lg bg-[#1B3B6F] hover:bg-[#142D57] text-white text-xs font-medium whitespace-nowrap"
                    >
                      <span>Open Official Portal</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                <div className="lg:col-span-5 space-y-3">
                  <h4 className="text-sm font-semibold text-[#1A1D21]">
                    Step-by-Step Status Lookup
                  </h4>
                  <ol className="space-y-2.5 list-decimal list-inside text-sm text-[#1A1D21] leading-relaxed">
                    {activeGuide.lookupSteps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </div>

                <div className="lg:col-span-7 space-y-3">
                  <h4 className="text-sm font-semibold text-[#1A1D21]">
                    Common Portal Status Messages Explained
                  </h4>
                  <div className="divide-y divide-[#E4DDD3] border border-[#E4DDD3] rounded-lg overflow-hidden">
                    {activeGuide.statusMeanings.map((item, idx) => (
                      <div key={idx} className="p-4 bg-[#FAF8F4] space-y-1">
                        <p className="font-mono text-xs font-semibold text-[#1B3B6F]">
                          {item.code}
                        </p>
                        <p className="text-sm text-[#1A1D21]">{item.meaning}</p>
                        <p className="text-xs text-[#15693E] font-medium">
                          Next step: {item.nextAction}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
