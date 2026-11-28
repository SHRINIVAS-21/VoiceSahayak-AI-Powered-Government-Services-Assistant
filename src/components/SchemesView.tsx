import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileCheck,
  Search,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { GOVERNMENT_SCHEMES } from '../data/schemes';
import { LANGUAGES } from '../data/languages';
import { isSafeGovernmentUrl } from '../lib/ragEngine';
import { speakTextAloud, stopSpeaking } from '../lib/voiceClient';
import type {
  GovernmentScheme,
  LanguageCode,
  SchemeCategory,
} from '../types';
import { SafeImage } from './SafeImage';

interface SchemesViewProps {
  language: LanguageCode;
  onStartApplication: (schemeId: string) => void;
  onGoToEligibility: () => void;
}

const CATEGORIES: ('All' | SchemeCategory)[] = [
  'All',
  'Agriculture',
  'Healthcare',
  'Housing',
  'Pension & Elderly',
  'Women & Child',
  'Business & Credit',
  'Education',
  'Employment',
];

export function SchemesView({
  language,
  onStartApplication,
  onGoToEligibility,
}: SchemesViewProps) {
  const pack = LANGUAGES[language];
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | SchemeCategory>('All');
  const [levelFilter, setLevelFilter] = useState<'All' | 'Central' | 'State'>('All');
  const [activeScheme, setActiveScheme] = useState<GovernmentScheme | null>(null);
  const [speakingSchemeId, setSpeakingSchemeId] = useState<string | null>(null);

  const filteredSchemes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return GOVERNMENT_SCHEMES.filter((scheme) => {
      if (selectedCategory !== 'All' && scheme.category !== selectedCategory) {
        return false;
      }
      if (levelFilter !== 'All' && scheme.level !== levelFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = `${scheme.name} ${scheme.shortName} ${scheme.ministry} ${scheme.summary} ${scheme.eligibilitySummary} ${scheme.states.join(' ')} ${scheme.keywords.join(' ')}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [searchQuery, selectedCategory, levelFilter]);

  const handleListenScheme = async (scheme: GovernmentScheme) => {
    if (speakingSchemeId === scheme.id) {
      stopSpeaking();
      setSpeakingSchemeId(null);
      return;
    }

    const narration = `${scheme.name}. Offered by ${scheme.ministry}. Benefit: ${scheme.benefitHeadline}. Eligibility: ${scheme.eligibilitySummary}. Official helpline: ${scheme.helpline}.`;
    await speakTextAloud(narration, language, {
      onStart: () => setSpeakingSchemeId(scheme.id),
      onEnd: () => setSpeakingSchemeId(null),
      onError: () => setSpeakingSchemeId(null),
    });
  };

  return (
    <div className="space-y-10">
      {/* Section Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-[#E4DDD3]">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-medium text-[#525866]">
            Verified Knowledge Base · {GOVERNMENT_SCHEMES.length} Central &amp; State Schemes
          </p>
          <h1 className="text-3xl sm:text-4xl font-semibold text-[#1A1D21] tracking-tight">
            Government Scheme Discovery
          </h1>
          <p className="text-base text-[#525866] leading-relaxed">
            Explore verified welfare benefits, eligibility rules, document requirements, and official portal links. Listen to any scheme summary aloud or launch a guided application packet.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToEligibility}
          className="px-5 py-2.5 min-h-[44px] rounded-lg bg-[#1B3B6F] hover:bg-[#142D57] text-white text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          {pack.labels.checkEligibility}
        </button>
      </section>

      {/* Editorial Documentary Context Pair */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="relative rounded-xl overflow-hidden border border-[#E4DDD3] h-52">
          <SafeImage
            src="/src/assets/images/civic_agriculture_support_1795832930905.jpg"
            alt="Indian farmer walking along lush green paddy fields in morning sunlight"
            fallbackTitle="Farmer & Rural Livelihood Schemes"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-5 flex flex-col justify-end text-white">
            <p className="text-xs text-white/85">Agriculture &amp; Rural Support</p>
            <p className="font-editorial text-xl font-medium">
              Direct income transfers, crop insurance &amp; 100-day rural wage guarantees
            </p>
          </div>
        </div>

        <div className="relative rounded-xl overflow-hidden border border-[#E4DDD3] h-52">
          <SafeImage
            src="/src/assets/images/civic_healthcare_seva_1795832931025.jpg"
            alt="Counselor assisting an elderly Indian couple with public welfare documents at a sunlit seva center"
            fallbackTitle="Healthcare, Pensions & Seva Kendra Guidance"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-5 flex flex-col justify-end text-white">
            <p className="text-xs text-white/85">Health, Senior Pensions &amp; Housing</p>
            <p className="font-editorial text-xl font-medium">
              ₹5 Lakh cashless hospital care, senior citizen pensions &amp; pucca housing grants
            </p>
          </div>
        </div>
      </section>

      {/* Search & Segmented Category Filter Bar */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-[#525866] absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <label htmlFor="scheme-search-input" className="sr-only">
              Search government schemes
            </label>
            <input
              id="scheme-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by scheme, benefit, state, or keyword (e.g., Ayushman, Kisan, Pension, Scholarship, Ration)..."
              className="w-full pl-10 pr-4 py-2.5 min-h-[44px] rounded-lg border border-[#D8CFC3] bg-white text-sm text-[#1A1D21] placeholder:text-[#7A808D] focus:border-[#1B3B6F] focus:outline-none"
            />
          </div>

          <div
            role="group"
            aria-label="Filter by government level"
            className="inline-flex items-center gap-1 p-1 bg-[#F2EFE9] rounded-lg self-start"
          >
            {(['All', 'Central', 'State'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevelFilter(lvl)}
                aria-pressed={levelFilter === lvl}
                className={`px-3.5 py-2 min-h-[36px] text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                  levelFilter === lvl
                    ? 'bg-white text-[#1A1D21] shadow-xs'
                    : 'text-[#525866] hover:text-[#1A1D21]'
                }`}
              >
                {lvl === 'All' ? 'All Levels' : `${lvl} Schemes`}
              </button>
            ))}
          </div>
        </div>

        {/* Category Filter Buttons */}
        <div
          role="group"
          aria-label="Filter schemes by category"
          className="flex flex-wrap items-center gap-1.5"
        >
          {CATEGORIES.map((category) => {
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                aria-pressed={active}
                className={`px-3.5 py-2 min-h-[38px] text-xs font-medium rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1B3B6F] text-white'
                    : 'bg-[#F2EFE9] text-[#1A1D21] hover:bg-[#E7E1D7]'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>
      </section>

      {/* Results Count */}
      <div className="flex items-center justify-between text-xs text-[#525866]">
        <p className="tabular-nums">
          Showing {filteredSchemes.length} of {GOVERNMENT_SCHEMES.length} verified schemes
        </p>
        {(searchQuery || selectedCategory !== 'All' || levelFilter !== 'All') && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('All');
              setLevelFilter('All');
            }}
            className="text-[#1B3B6F] font-medium hover:underline cursor-pointer"
          >
            Reset Filters
          </button>
        )}
      </div>

      {/* Scheme Catalog Grid */}
      {filteredSchemes.length === 0 ? (
        <div className="bg-white border border-[#E4DDD3] rounded-xl p-10 text-center space-y-3">
          <p className="font-editorial text-xl font-semibold text-[#1A1D21]">
            No matching schemes found
          </p>
          <p className="text-sm text-[#525866]">
            Try clearing your search term or selecting “All” categories to browse every central and state scheme.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('All');
              setLevelFilter('All');
            }}
            className="px-4 py-2 min-h-[40px] rounded-lg bg-[#1B3B6F] text-white text-sm font-medium cursor-pointer"
          >
            Show All Schemes
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredSchemes.map((scheme) => {
            const isSpeaking = speakingSchemeId === scheme.id;
            return (
              <article
                key={scheme.id}
                className="bg-white border border-[#E4DDD3] rounded-xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  {/* Quiet unboxed metadata line */}
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#525866]">
                    <span className="font-medium text-[#1B3B6F]">{scheme.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {scheme.level}
                      {scheme.states[0] !== 'All' ? ` (${scheme.states.join(', ')})` : ' · Pan-India'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      Helpline {scheme.helpline}
                    </span>
                  </div>

                  <h2 className="text-xl font-semibold text-[#1A1D21] leading-snug">
                    {scheme.name}
                  </h2>

                  <p className="text-sm font-semibold text-[#15693E] tabular-nums">
                    {scheme.benefitHeadline}
                  </p>

                  <p className="text-sm text-[#525866] leading-relaxed">
                    {scheme.summary}
                  </p>

                  <p className="text-xs text-[#525866] pt-2 border-t border-[#E4DDD3]/70">
                    <span className="font-semibold text-[#1A1D21]">Eligibility: </span>
                    {scheme.eligibilitySummary}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E4DDD3]">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveScheme(scheme)}
                      className="px-3.5 py-2 min-h-[40px] rounded-lg border border-[#E4DDD3] bg-[#FAF8F4] hover:bg-[#F2EFE9] text-xs font-medium text-[#1A1D21] whitespace-nowrap cursor-pointer"
                    >
                      View Details &amp; Docs
                    </button>
                    <button
                      type="button"
                      onClick={() => handleListenScheme(scheme)}
                      aria-label={`Listen to summary of ${scheme.shortName}`}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-[#E4DDD3] bg-white hover:bg-[#F2EFE9] text-xs font-medium text-[#1B3B6F] whitespace-nowrap cursor-pointer"
                    >
                      {isSpeaking ? (
                        <>
                          <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                          <span>{pack.labels.stopAudio}</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{pack.labels.listenAnswer}</span>
                        </>
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onStartApplication(scheme.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-[#1B3B6F] hover:bg-[#142D57] text-white text-xs font-medium whitespace-nowrap cursor-pointer"
                  >
                    <FileCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{pack.labels.prepareApp}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Scheme Detail Modal */}
      {activeScheme && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="scheme-detail-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setActiveScheme(null)}
        >
          <div
            className="bg-[#FAF8F4] border border-[#E4DDD3] rounded-xl max-w-2xl w-full max-h-[88vh] overflow-y-auto p-6 sm:p-8 space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E4DDD3] pb-4">
              <div className="space-y-1.5">
                <p className="text-xs text-[#525866]">
                  {activeScheme.ministry} · {activeScheme.level}
                </p>
                <h2
                  id="scheme-detail-title"
                  className="text-2xl font-semibold text-[#1A1D21]"
                >
                  {activeScheme.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveScheme(null)}
                aria-label="Close scheme details"
                className="w-10 h-10 rounded-lg border border-[#E4DDD3] bg-white hover:bg-[#F2EFE9] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-base font-semibold text-[#15693E] tabular-nums">
                {activeScheme.benefitHeadline}
              </p>
              <p className="text-sm text-[#1A1D21] leading-relaxed">
                {activeScheme.summary}
              </p>
              <p className="text-sm text-[#525866] leading-relaxed">
                <span className="font-semibold text-[#1A1D21]">Who can apply: </span>
                {activeScheme.eligibilitySummary}
              </p>
            </div>

            <div className="space-y-3 pt-4 border-t border-[#E4DDD3]">
              <h3 className="text-base font-semibold text-[#1A1D21]">
                Required Documents Checklist
              </h3>
              <ul className="space-y-2.5">
                {activeScheme.documents.map((doc) => (
                  <li key={doc.id} className="flex items-start gap-2.5 text-sm">
                    <CheckCircle2
                      className="w-4 h-4 text-[#15693E] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-medium text-[#1A1D21]">
                        {doc.name}{' '}
                        <span className="text-xs font-normal text-[#525866]">
                          ({doc.required ? 'Mandatory' : 'If applicable'})
                        </span>
                      </p>
                      <p className="text-xs text-[#525866]">
                        Where to obtain: {doc.whereToGet}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-3 pt-4 border-t border-[#E4DDD3]">
              <h3 className="text-base font-semibold text-[#1A1D21]">
                Step-by-Step Application Procedure
              </h3>
              <ol className="space-y-2 list-decimal list-inside text-sm text-[#1A1D21] leading-relaxed">
                {activeScheme.applicationSteps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-5 border-t border-[#E4DDD3]">
              <div className="space-y-1 text-xs text-[#525866]">
                <p className="font-mono tabular-nums">
                  {pack.labels.helpline}: {activeScheme.helpline}
                </p>
                {isSafeGovernmentUrl(activeScheme.officialPortalUrl) && (
                  <a
                    href={activeScheme.officialPortalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1B3B6F] hover:underline"
                  >
                    <span>Visit {activeScheme.officialPortalName}</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  const id = activeScheme.id;
                  setActiveScheme(null);
                  onStartApplication(id);
                }}
                className="px-5 py-2.5 min-h-[44px] rounded-lg bg-[#1B3B6F] hover:bg-[#142D57] text-white text-sm font-medium cursor-pointer"
              >
                {pack.labels.prepareApp}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
