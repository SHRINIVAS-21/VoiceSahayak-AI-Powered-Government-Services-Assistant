import { GOVERNMENT_SCHEMES, GRIEVANCE_PORTALS } from '../data/schemes.ts';
import type { GovernmentScheme, GrievancePortalInfo, RetrievedSource } from '../types/index.ts';

const SYNONYM_MAP: Record<string, string[]> = {
  // Hindi / regional transliterations & common citizen terms
  kisan: ['farmer', 'agriculture', 'crop', 'pm-kisan', 'land'],
  kheti: ['farmer', 'agriculture', 'crop'],
  rythu: ['farmer', 'agriculture', 'andhra', 'telangana', 'rythu'],
  pension: ['pension', 'elderly', 'senior', 'widow', 'old', 'atal', 'nsap'],
  vriddha: ['pension', 'elderly', 'senior', 'nsap'],
  budhapa: ['pension', 'elderly', 'senior', 'nsap'],
  mother: ['elderly', 'senior', 'women', 'pension', 'health'],
  father: ['elderly', 'senior', 'pension', 'health'],
  hospital: ['health', 'medical', 'ayushman', 'pmjay', 'surgery'],
  ilaj: ['health', 'hospital', 'ayushman', 'medical'],
  arogyasri: ['health', 'hospital', 'ayushman', 'pmjay'],
  ghar: ['house', 'housing', 'awas', 'pmay'],
  makan: ['house', 'housing', 'awas', 'pmay'],
  illu: ['house', 'housing', 'awas', 'pmay'],
  gas: ['lpg', 'cylinder', 'ujjwala', 'pmuy', 'cooking'],
  cylinder: ['lpg', 'gas', 'ujjwala', 'pmuy'],
  ration: ['ration', 'food', 'rice', 'wheat', 'nfsa', 'pds'],
  loan: ['loan', 'mudra', 'svanidhi', 'credit', 'business', 'vendor'],
  vyapar: ['business', 'mudra', 'loan', 'shop'],
  thela: ['street', 'vendor', 'svanidhi', 'cart'],
  beti: ['girl', 'daughter', 'sukanya', 'ssy'],
  daughter: ['girl', 'sukanya', 'ssy'],
  student: ['student', 'scholarship', 'education', 'nsp', 'college', 'school'],
  chhatravritti: ['student', 'scholarship', 'nsp'],
  padhai: ['student', 'scholarship', 'education', 'nsp'],
  mazdoor: ['daily', 'wage', 'labour', 'mgnrega', 'employment'],
  rozgar: ['employment', 'mgnrega', 'job', 'wage'],
  carpenter: ['artisan', 'vishwakarma', 'craft'],
  tailor: ['artisan', 'vishwakarma', 'craft'],
  mahila: ['women', 'ladki', 'ujjwala', 'maharashtra'],
  // Devanagari & Telugu key terms
  'किसान': ['farmer', 'kisan', 'agriculture', 'pm-kisan'],
  'पेंशन': ['pension', 'elderly', 'senior', 'nsap'],
  'आयुष्मान': ['ayushman', 'health', 'hospital', 'pmjay'],
  'इलाज': ['health', 'hospital', 'ayushman'],
  'आवास': ['awas', 'housing', 'house', 'pmay'],
  'राशन': ['ration', 'nfsa', 'food', 'pds'],
  'गैस': ['gas', 'lpg', 'ujjwala'],
  'लोन': ['loan', 'mudra', 'svanidhi', 'business'],
  'ठेला': ['street', 'vendor', 'svanidhi'],
  'छात्रवृत्ति': ['scholarship', 'student', 'nsp'],
  'रైతు': ['farmer', 'rythu', 'agriculture', 'andhra', 'telangana'],
  'రైతు': ['farmer', 'rythu', 'agriculture', 'andhra', 'telangana'],
  'పెన్షన్': ['pension', 'elderly', 'senior', 'nsap'],
  'ఆరోగ్య': ['health', 'hospital', 'ayushman'],
  'రుణం': ['loan', 'mudra', 'svanidhi'],
  'రేషన్': ['ration', 'nfsa', 'food'],
  'शेतकरी': ['farmer', 'kisan', 'agriculture'],
  'लाडकी': ['ladki', 'bahin', 'maharashtra', 'women'],
  'விவசாயி': ['farmer', 'kisan', 'agriculture'],
  'ஓய்வூதியம்': ['pension', 'elderly', 'senior'],
  'কৃষক': ['farmer', 'kisan', 'agriculture'],
  'পেনশন': ['pension', 'elderly', 'senior'],
};

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 2);
}

function expandTokens(tokens: string[]): string[] {
  const expanded = new Set<string>(tokens);
  for (const token of tokens) {
    const mapped = SYNONYM_MAP[token];
    if (mapped) {
      for (const syn of mapped) {
        expanded.add(syn);
      }
    }
    // Check substring match for compound Hindi/Telugu words
    for (const [key, syns] of Object.entries(SYNONYM_MAP)) {
      if (key.length >= 3 && token.includes(key)) {
        for (const syn of syns) {
          expanded.add(syn);
        }
      }
    }
  }
  return Array.from(expanded);
}

export function retrieveRelevantSchemes(
  query: string,
  options?: { state?: string; limit?: number }
): { schemes: GovernmentScheme[]; sources: RetrievedSource[] } {
  const limit = options?.limit ?? 4;
  const rawTokens = tokenize(query);
  const queryTokens = expandTokens(rawTokens);

  if (queryTokens.length === 0) {
    const defaults = GOVERNMENT_SCHEMES.slice(0, limit);
    return {
      schemes: defaults,
      sources: defaults.map((s) => ({
        id: s.id,
        shortName: s.shortName,
        name: s.name,
        ministry: s.ministry,
        officialPortalUrl: s.officialPortalUrl,
        officialPortalName: s.officialPortalName,
        helpline: s.helpline,
        relevanceScore: 1,
      })),
    };
  }

  const stateQuery = options?.state?.toLowerCase();

  const scored = GOVERNMENT_SCHEMES.map((scheme) => {
    let score = 0;
    const searchableName = `${scheme.name} ${scheme.shortName} ${scheme.category}`.toLowerCase();
    const searchableBody = `${scheme.summary} ${scheme.eligibilitySummary} ${scheme.ministry}`.toLowerCase();
    const keywordSet = new Set(scheme.keywords.map((k) => k.toLowerCase()));

    for (const token of queryTokens) {
      if (scheme.id.toLowerCase().includes(token)) score += 6;
      if (keywordSet.has(token)) score += 5;
      if (searchableName.includes(token)) score += 4;
      if (searchableBody.includes(token)) score += 2;
    }

    // Boost state-specific matches when user mentions or selects that state
    const schemeStatesLower = scheme.states.map((st) => st.toLowerCase());
    if (!schemeStatesLower.includes('all')) {
      const mentionedState = schemeStatesLower.some(
        (st) =>
          query.toLowerCase().includes(st) ||
          (stateQuery && stateQuery === st)
      );
      if (mentionedState) {
        score += 7;
      } else if (stateQuery) {
        score -= 4;
      }
    }

    return { scheme, score };
  });

  scored.sort((a, b) => b.score - a.score);

  const topMatches = scored.filter((item) => item.score > 0).slice(0, limit);
  const selected =
    topMatches.length > 0
      ? topMatches
      : scored.slice(0, Math.min(3, limit));

  return {
    schemes: selected.map((item) => item.scheme),
    sources: selected.map((item) => ({
      id: item.scheme.id,
      shortName: item.scheme.shortName,
      name: item.scheme.name,
      ministry: item.scheme.ministry,
      officialPortalUrl: item.scheme.officialPortalUrl,
      officialPortalName: item.scheme.officialPortalName,
      helpline: item.scheme.helpline,
      relevanceScore: Math.max(1, item.score),
    })),
  };
}

export function isSafeGovernmentUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

export function recommendGrievancePortal(issueText: string): GrievancePortalInfo {
  const lower = issueText.toLowerCase();

  if (
    lower.includes('pm-kisan') ||
    lower.includes('pm kisan') ||
    lower.includes('kisan') ||
    lower.includes('crop') ||
    lower.includes('fasal') ||
    lower.includes('किसान') ||
    lower.includes('రైతు')
  ) {
    return GRIEVANCE_PORTALS[1]; // PM-KISAN & Krishi Rakshak
  }

  if (
    lower.includes('ration') ||
    lower.includes('rice') ||
    lower.includes('wheat') ||
    lower.includes('dealer') ||
    lower.includes('pds') ||
    lower.includes('राशन') ||
    lower.includes('రేషన్')
  ) {
    return GRIEVANCE_PORTALS[2]; // NFSA Food & Ration Helpline
  }

  if (
    lower.includes('electricity') ||
    lower.includes('bill') ||
    lower.includes('cylinder') ||
    lower.includes('lpg') ||
    lower.includes('bank charge') ||
    lower.includes('consumer') ||
    lower.includes('overcharg')
  ) {
    return GRIEVANCE_PORTALS[3]; // National Consumer Helpline 1915
  }

  if (
    lower.includes('handpump') ||
    lower.includes('water') ||
    lower.includes('road') ||
    lower.includes('drain') ||
    lower.includes('village') ||
    lower.includes('panchayat') ||
    lower.includes('street light') ||
    lower.includes('certificate')
  ) {
    return GRIEVANCE_PORTALS[4]; // State CM Jan Sunwai
  }

  return GRIEVANCE_PORTALS[0]; // Default: CPGRAMS
}

export function buildRagContextForPrompt(schemes: GovernmentScheme[]): string {
  return schemes
    .map(
      (s, idx) =>
        `[Source ${idx + 1}: ${s.name}]
Ministry: ${s.ministry} (${s.level}${s.states[0] !== 'All' ? ` - ${s.states.join(', ')}` : ' - Pan-India'})
Benefits: ${s.benefitHeadline}
Eligibility: ${s.eligibilitySummary}
Required Documents: ${s.documents.map((d) => d.name).join('; ')}
How to Apply: ${s.applicationSteps.join(' ')}
Official Portal: ${s.officialPortalUrl} | Helpline: ${s.helpline}`
    )
    .join('\n\n');
}
