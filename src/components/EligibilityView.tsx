import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Brain,
  CheckCircle2,
  ExternalLink,
  FileCheck,
  Info,
  Square,
  Volume2,
  XCircle,
} from 'lucide-react';
import { INDIAN_STATES } from '../data/schemes';
import { evaluateEligibility, summarizeEligibility } from '../lib/eligibility';
import { isSafeGovernmentUrl } from '../lib/ragEngine';
import { speakTextAloud, stopSpeaking } from '../lib/voiceClient';
import type {
  CitizenProfile,
  GenderType,
  LanguageCode,
  OccupationType,
  ResidenceType,
  SocialCategory,
} from '../types';

interface EligibilityViewProps {
  language: LanguageCode;
  profile: CitizenProfile;
  onSaveProfile: (profile: CitizenProfile) => void;
  onStartApplication: (schemeId: string) => void;
}

const OCCUPATION_OPTIONS: { value: OccupationType; label: string }[] = [
  { value: 'farmer', label: 'Farmer / Cultivator' },
  { value: 'daily_wage', label: 'Daily Wage / Rural Labourer' },
  { value: 'street_vendor', label: 'Street Vendor / Hawker' },
  { value: 'artisan', label: 'Traditional Artisan / Craftsperson' },
  { value: 'small_business', label: 'Small Shop / Micro Business' },
  { value: 'student', label: 'School / College Student' },
  { value: 'homemaker', label: 'Homemaker' },
  { value: 'salaried', label: 'Salaried Employee' },
  { value: 'retired_unemployed', label: 'Senior / Retired / Seeking Work' },
];

export function EligibilityView({
  language,
  profile,
  onSaveProfile,
  onStartApplication,
}: EligibilityViewProps) {
  const [formState, setFormState] = useState<CitizenProfile>(profile);
  const [ageInput, setAgeInput] = useState(String(profile.age));
  const [incomeInput, setIncomeInput] = useState(String(profile.annualIncomeInr));
  const [validationError, setValidationError] = useState<string | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'matched' | 'all'>('matched');

  // Optional AI deep audit state
  const [deepThinking, setDeepThinking] = useState(false);
  const [aiAuditText, setAiAuditText] = useState<string | null>(null);
  const [aiAuditMeta, setAiAuditMeta] = useState<string | null>(null);
  const [aiAuditError, setAiAuditError] = useState<string | null>(null);
  const [aiAuditPaidRequired, setAiAuditPaidRequired] = useState(false);
  const [isAuditing, setIsAuditing] = useState(false);
  const [isSpeakingAudit, setIsSpeakingAudit] = useState(false);

  const evaluations = useMemo(() => evaluateEligibility(profile), [profile]);
  const summary = useMemo(() => summarizeEligibility(evaluations), [evaluations]);

  const visibleEvaluations = useMemo(() => {
    if (statusFilter === 'all') return evaluations;
    return evaluations.filter((e) => e.status !== 'ineligible');
  }, [evaluations, statusFilter]);

  const handleCheckEligibility = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAge = Number(ageInput);
    const parsedIncome = Number(incomeInput);

    if (!Number.isFinite(parsedAge) || parsedAge < 1 || parsedAge > 110) {
      setValidationError('Please enter a valid age between 1 and 110 years.');
      return;
    }

    if (!Number.isFinite(parsedIncome) || parsedIncome < 0 || parsedIncome > 50000000) {
      setValidationError('Please enter a valid approximate annual household income in rupees.');
      return;
    }

    setValidationError(null);
    const updated: CitizenProfile = {
      ...formState,
      age: Math.round(parsedAge),
      annualIncomeInr: Math.round(parsedIncome),
    };
    onSaveProfile(updated);
    setHasSubmitted(true);
    setAiAuditText(null);
    setAiAuditError(null);
  };

  const runAiEligibilityAudit = async (overrideDeep?: boolean) => {
    const useDeep = overrideDeep !== undefined ? overrideDeep : deepThinking;
    setIsAuditing(true);
    setAiAuditError(null);
    setAiAuditPaidRequired(false);

    const matchedSummary = evaluations
      .filter((e) => e.status !== 'ineligible')
      .map(
        (e) =>
          `- ${e.scheme.name} (${e.status.toUpperCase()}): ${e.scheme.benefitHeadline}. Reasons: ${e.matchedReasons.join('; ')}${e.missingOrVerifyReasons.length ? ` | Verify: ${e.missingOrVerifyReasons.join('; ')}` : ''}`
      )
      .join('\n');

    try {
      const resp = await fetch('/api/eligibility-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile,
          matchedSummary,
          language,
          deepThinking: useDeep,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setAiAuditError(data.error || 'Could not complete AI eligibility audit.');
        setAiAuditPaidRequired(Boolean(data.paidKeyRequired));
        return;
      }
      setAiAuditText(data.analysis);
      setAiAuditMeta(
        data.usedThinkingMode
          ? 'Analyzed with Gemini 4 Carbon (High Thinking)'
          : 'Analyzed with Gemini 4 Hydrogen'
      );
    } catch {
      setAiAuditError('Network error while contacting VoiceSahayak advisory engine.');
    } finally {
      setIsAuditing(false);
    }
  };

  const handleToggleAuditAudio = async () => {
    if (!aiAuditText) return;
    if (isSpeakingAudit) {
      stopSpeaking();
      setIsSpeakingAudit(false);
      return;
    }
    await speakTextAloud(aiAuditText, language, {
      onStart: () => setIsSpeakingAudit(true),
      onEnd: () => setIsSpeakingAudit(false),
      onError: () => setIsSpeakingAudit(false),
    });
  };

  return (
    <div className="space-y-10">
      <section className="space-y-2 pb-6 border-b border-[#E4DDD3]">
        <p className="text-xs font-medium text-[#525866]">
          Personalized Citizen Screening · Saved Locally on Your Device
        </p>
        <h1 className="text-3xl sm:text-4xl font-semibold text-[#1A1D21] tracking-tight">
          Personalized Eligibility Checker
        </h1>
        <p className="text-base text-[#525866] max-w-3xl leading-relaxed">
          Share basic household details—state, occupation, age, and approximate annual income—to immediately see verified central and state schemes matching your profile.
        </p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Form Column */}
        <form
          onSubmit={handleCheckEligibility}
          noValidate
          className="lg:col-span-5 bg-white border border-[#E4DDD3] rounded-xl p-6 space-y-5"
        >
          <h2 className="text-xl font-semibold text-[#1A1D21]">
            Citizen Profile Details
          </h2>

          {validationError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#912018]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{validationError}</span>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label
                htmlFor="elig-state"
                className="block text-sm font-medium text-[#1A1D21] mb-1.5"
              >
                State / Union Territory
              </label>
              <select
                id="elig-state"
                value={formState.state}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, state: e.target.value }))
                }
                className="w-full min-h-[44px] rounded-lg border border-[#D8CFC3] bg-white px-3.5 py-2 text-sm text-[#1A1D21]"
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="elig-age"
                  className="block text-sm font-medium text-[#1A1D21] mb-1.5"
                >
                  Age (Years)
                </label>
                <input
                  id="elig-age"
                  type="number"
                  min={1}
                  max={110}
                  value={ageInput}
                  onChange={(e) => setAgeInput(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-[#D8CFC3] bg-white px-3.5 py-2 text-sm text-[#1A1D21] tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="elig-gender"
                  className="block text-sm font-medium text-[#1A1D21] mb-1.5"
                >
                  Gender
                </label>
                <select
                  id="elig-gender"
                  value={formState.gender}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      gender: e.target.value as GenderType,
                    }))
                  }
                  className="w-full min-h-[44px] rounded-lg border border-[#D8CFC3] bg-white px-3.5 py-2 text-sm text-[#1A1D21]"
                >
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="elig-occupation"
                className="block text-sm font-medium text-[#1A1D21] mb-1.5"
              >
                Primary Occupation
              </label>
              <select
                id="elig-occupation"
                value={formState.occupation}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    occupation: e.target.value as OccupationType,
                  }))
                }
                className="w-full min-h-[44px] rounded-lg border border-[#D8CFC3] bg-white px-3.5 py-2 text-sm text-[#1A1D21]"
              >
                {OCCUPATION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="elig-income"
                className="block text-sm font-medium text-[#1A1D21] mb-1.5"
              >
                Approximate Annual Household Income (₹)
              </label>
              <input
                id="elig-income"
                type="number"
                min={0}
                step={5000}
                value={incomeInput}
                onChange={(e) => setIncomeInput(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-[#D8CFC3] bg-white px-3.5 py-2 text-sm text-[#1A1D21] font-mono tabular-nums"
              />
              <p className="text-xs text-[#525866] mt-1">
                Example: 120000 for ₹1.2 Lakh per year
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="elig-residence"
                  className="block text-sm font-medium text-[#1A1D21] mb-1.5"
                >
                  Residence Area
                </label>
                <select
                  id="elig-residence"
                  value={formState.residence}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      residence: e.target.value as ResidenceType,
                    }))
                  }
                  className="w-full min-h-[44px] rounded-lg border border-[#D8CFC3] bg-white px-3.5 py-2 text-sm text-[#1A1D21]"
                >
                  <option value="rural">Rural (Village / Panchayat)</option>
                  <option value="urban">Urban (Town / City)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="elig-category"
                  className="block text-sm font-medium text-[#1A1D21] mb-1.5"
                >
                  Social Category
                </label>
                <select
                  id="elig-category"
                  value={formState.socialCategory}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      socialCategory: e.target.value as SocialCategory,
                    }))
                  }
                  className="w-full min-h-[44px] rounded-lg border border-[#D8CFC3] bg-white px-3.5 py-2 text-sm text-[#1A1D21]"
                >
                  <option value="general">General</option>
                  <option value="obc">OBC</option>
                  <option value="sc">SC</option>
                  <option value="st">ST</option>
                  <option value="ews">EWS</option>
                </select>
              </div>
            </div>

            <fieldset className="space-y-2.5 pt-2 border-t border-[#E4DDD3]">
              <legend className="text-sm font-medium text-[#1A1D21] mb-1">
                Household Circumstances
              </legend>

              <label className="flex items-center gap-3 text-sm text-[#1A1D21] cursor-pointer py-1">
                <input
                  type="checkbox"
                  checked={formState.hasRationOrBplCard}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      hasRationOrBplCard: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 accent-[#1B3B6F]"
                />
                <span>Family holds BPL / Priority / Antyodaya Ration Card</span>
              </label>

              <label className="flex items-center gap-3 text-sm text-[#1A1D21] cursor-pointer py-1">
                <input
                  type="checkbox"
                  checked={formState.ownsAgriculturalLand}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      ownsAgriculturalLand: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 accent-[#1B3B6F]"
                />
                <span>Family owns cultivable agricultural land</span>
              </label>

              <label className="flex items-center gap-3 text-sm text-[#1A1D21] cursor-pointer py-1">
                <input
                  type="checkbox"
                  checked={formState.hasGirlChildUnder10}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      hasGirlChildUnder10: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 accent-[#1B3B6F]"
                />
                <span>Family has a girl child aged below 10 years</span>
              </label>
            </fieldset>
          </div>

          <button
            type="submit"
            className="w-full py-3 px-5 min-h-[46px] rounded-lg bg-[#1B3B6F] hover:bg-[#142D57] text-white text-sm font-medium transition-colors cursor-pointer"
          >
            Check Eligible Schemes
          </button>
        </form>

        {/* Right Results Column */}
        <div className="lg:col-span-7 space-y-6">
          {/* Summary Strip (clean unboxed tabular grid) */}
          {hasSubmitted && (
            <div className="bg-white border border-[#E4DDD3] rounded-xl p-5 grid grid-cols-3 divide-x divide-[#E4DDD3]">
              <div className="pr-4">
                <p className="text-xs text-[#525866]">Strong Matches</p>
                <p
                  data-testid="eligible-count"
                  className="font-mono text-2xl font-semibold text-[#15693E] tabular-nums mt-1"
                >
                  {summary.eligibleCount}
                </p>
              </div>
              <div className="px-4">
                <p className="text-xs text-[#525866]">Verify Documents</p>
                <p className="font-mono text-2xl font-semibold text-[#C25314] tabular-nums mt-1">
                  {summary.likelyCount}
                </p>
              </div>
              <div className="pl-4">
                <p className="text-xs text-[#525866]">Active Profile</p>
                <p className="text-sm font-semibold text-[#1A1D21] mt-1.5 truncate">
                  {profile.state} · ₹{profile.annualIncomeInr.toLocaleString('en-IN')}
                </p>
              </div>
            </div>
          )}

          {/* Optional AI Personalized Priority Advisor */}
          <div className="bg-[#F2EFE9] border border-[#E4DDD3] rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Brain className="w-4 h-4 text-[#1B3B6F]" aria-hidden="true" />
                  <h3 className="text-base font-semibold text-[#1A1D21]">
                    AI Personalized Action Plan
                  </h3>
                </div>
                <p className="text-xs text-[#525866]">
                  Get a spoken-friendly priority roadmap explaining which schemes you can safely combine and what documents to verify first.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  role="switch"
                  aria-checked={deepThinking}
                  onClick={() => setDeepThinking((prev) => !prev)}
                  className={`px-3 py-2 min-h-[38px] rounded-lg text-xs font-medium border whitespace-nowrap cursor-pointer ${
                    deepThinking
                      ? 'bg-[#1B3B6F] text-white border-[#1B3B6F]'
                      : 'bg-white text-[#1A1D21] border-[#D8CFC3]'
                  }`}
                >
                  {deepThinking ? 'Deep Thinking: On' : 'Standard AI'}
                </button>
                <button
                  type="button"
                  disabled={isAuditing}
                  onClick={() => runAiEligibilityAudit()}
                  className="px-4 py-2 min-h-[38px] rounded-lg bg-[#C25314] hover:bg-[#A3430E] disabled:opacity-50 text-white text-xs font-medium whitespace-nowrap cursor-pointer"
                >
                  {isAuditing ? 'Analyzing...' : 'Generate Roadmap'}
                </button>
              </div>
            </div>

            {aiAuditError && (
              <div
                role="alert"
                className="p-3.5 rounded-lg bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#912018] space-y-2"
              >
                <p>{aiAuditError}</p>
                {aiAuditPaidRequired && (
                  <button
                    type="button"
                    onClick={() => {
                      setDeepThinking(false);
                      runAiEligibilityAudit(false);
                    }}
                    className="px-3 py-1.5 rounded-md bg-[#1B3B6F] text-white text-xs font-medium cursor-pointer"
                  >
                    Run with Standard Mode (Gemini 4 Hydrogen)
                  </button>
                )}
              </div>
            )}

            {aiAuditText && (
              <div className="bg-white border border-[#E4DDD3] rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs text-[#525866]">
                  <span>{aiAuditMeta}</span>
                  <button
                    type="button"
                    onClick={handleToggleAuditAudio}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#E4DDD3] text-[#1B3B6F] font-medium hover:bg-[#F2EFE9] cursor-pointer"
                  >
                    {isSpeakingAudit ? (
                      <>
                        <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                        <span>Stop Audio</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Listen Aloud</span>
                      </>
                    )}
                  </button>
                </div>
                <div className="text-sm text-[#1A1D21] leading-relaxed whitespace-pre-wrap">
                  {aiAuditText}
                </div>
              </div>
            )}
          </div>

          {/* Filter Toggle: Matched vs All Schemes */}
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-xl font-semibold text-[#1A1D21]">
              Eligibility Results
            </h2>
            <div
              role="group"
              aria-label="Filter eligibility results"
              className="inline-flex items-center gap-1 p-1 bg-[#F2EFE9] rounded-lg"
            >
              <button
                type="button"
                onClick={() => setStatusFilter('matched')}
                aria-pressed={statusFilter === 'matched'}
                className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  statusFilter === 'matched'
                    ? 'bg-white text-[#1A1D21] shadow-xs'
                    : 'text-[#525866]'
                }`}
              >
                Eligible &amp; Likely ({summary.eligibleCount + summary.likelyCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                aria-pressed={statusFilter === 'all'}
                className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  statusFilter === 'all'
                    ? 'bg-white text-[#1A1D21] shadow-xs'
                    : 'text-[#525866]'
                }`}
              >
                All Schemes ({evaluations.length})
              </button>
            </div>
          </div>

          {/* Result List */}
          <div className="space-y-4">
            {visibleEvaluations.map((item) => {
              const statusLabel =
                item.status === 'eligible'
                  ? 'Eligible Match'
                  : item.status === 'likely'
                  ? 'Likely Eligible — Verify Documents'
                  : 'Not Currently Eligible';

              const statusColor =
                item.status === 'eligible'
                  ? 'text-[#15693E]'
                  : item.status === 'likely'
                  ? 'text-[#C25314]'
                  : 'text-[#525866]';

              return (
                <article
                  key={item.scheme.id}
                  className="bg-white border border-[#E4DDD3] rounded-xl p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      {item.status === 'eligible' ? (
                        <CheckCircle2 className="w-4 h-4 text-[#15693E]" aria-hidden="true" />
                      ) : item.status === 'likely' ? (
                        <Info className="w-4 h-4 text-[#C25314]" aria-hidden="true" />
                      ) : (
                        <XCircle className="w-4 h-4 text-[#525866]" aria-hidden="true" />
                      )}
                      <span className={`font-semibold ${statusColor}`}>
                        {statusLabel}
                      </span>
                      <span aria-hidden="true" className="text-[#525866]">·</span>
                      <span className="text-[#525866]">{item.scheme.category}</span>
                    </div>
                    <span className="text-xs font-mono text-[#525866] tabular-nums">
                      Helpline {item.scheme.helpline}
                    </span>
                  </div>

                  <h3 className="font-editorial text-lg font-semibold text-[#1A1D21]">
                    {item.scheme.name}
                  </h3>

                  <p className="text-sm font-medium text-[#15693E] tabular-nums">
                    {item.scheme.benefitHeadline}
                  </p>

                  <ul className="space-y-1 text-xs text-[#525866]">
                    {item.matchedReasons.map((reason, idx) => (
                      <li key={`m-${idx}`}>• {reason}</li>
                    ))}
                    {item.missingOrVerifyReasons.map((reason, idx) => (
                      <li key={`v-${idx}`} className="text-[#9A4210] font-medium">
                        • Verify: {reason}
                      </li>
                    ))}
                    {item.disqualifyingReasons.map((reason, idx) => (
                      <li key={`d-${idx}`} className="text-[#912018]">
                        • Exclusion: {reason}
                      </li>
                    ))}
                  </ul>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E4DDD3]">
                    {isSafeGovernmentUrl(item.scheme.officialPortalUrl) ? (
                      <a
                        href={item.scheme.officialPortalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1B3B6F] hover:underline"
                      >
                        <span>{item.scheme.officialPortalName}</span>
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    ) : (
                      <span />
                    )}

                    {item.status !== 'ineligible' && (
                      <button
                        type="button"
                        onClick={() => onStartApplication(item.scheme.id)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-lg bg-[#1B3B6F] hover:bg-[#142D57] text-white text-xs font-medium whitespace-nowrap cursor-pointer"
                      >
                        <FileCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Prepare Application</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
