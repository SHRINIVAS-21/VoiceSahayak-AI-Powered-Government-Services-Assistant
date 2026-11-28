import { GOVERNMENT_SCHEMES } from '../data/schemes';
import type {
  CitizenProfile,
  EligibilityEvaluation,
  GovernmentScheme,
  MatchStatus,
} from '../types';

export function evaluateSingleScheme(
  scheme: GovernmentScheme,
  profile: CitizenProfile
): EligibilityEvaluation {
  const matchedReasons: string[] = [];
  const missingOrVerifyReasons: string[] = [];
  const disqualifyingReasons: string[] = [];

  // 1. State scope check
  const isNationwide = scheme.states.includes('All');
  const matchesState = isNationwide || scheme.states.includes(profile.state);
  if (!matchesState) {
    disqualifyingReasons.push(
      `Available specifically for residents of ${scheme.states.join(', ')}`
    );
  } else {
    matchedReasons.push(
      isNationwide
        ? 'Available nationwide across all Indian states & UTs'
        : `Active state program in ${profile.state}`
    );
  }

  // Special nationwide senior rule for Ayushman Bharat Vaya Vandana (70+)
  const isAyushmanSeniorOverride =
    scheme.id === 'ayushman-pmjay' && profile.age >= 70;

  // 2. Age check
  if (scheme.rules.minAge !== undefined) {
    if (profile.age < scheme.rules.minAge) {
      disqualifyingReasons.push(
        `Minimum age requirement is ${scheme.rules.minAge} years (entered ${profile.age})`
      );
    } else {
      matchedReasons.push(`Meets age requirement (${scheme.rules.minAge}+ years)`);
    }
  }

  if (scheme.rules.maxAge !== undefined) {
    if (profile.age > scheme.rules.maxAge) {
      disqualifyingReasons.push(
        `Maximum entry age is ${scheme.rules.maxAge} years (entered ${profile.age})`
      );
    } else {
      matchedReasons.push(`Within eligible age bracket (up to ${scheme.rules.maxAge} years)`);
    }
  }

  // 3. Gender check
  if (scheme.rules.genders && scheme.rules.genders.length > 0) {
    if (!scheme.rules.genders.includes(profile.gender)) {
      disqualifyingReasons.push(
        `Targeted specifically for ${scheme.rules.genders.join('/')} applicants`
      );
    } else {
      matchedReasons.push('Matches applicant gender criteria');
    }
  }

  // 4. Residence check (Rural / Urban)
  if (scheme.rules.residence && scheme.rules.residence.length > 0) {
    if (!scheme.rules.residence.includes(profile.residence)) {
      disqualifyingReasons.push(
        `Designed for ${scheme.rules.residence.join('/')} area households`
      );
    } else {
      matchedReasons.push(`Matches ${profile.residence} area eligibility`);
    }
  }

  // 5. Occupation check
  if (scheme.rules.occupations && scheme.rules.occupations.length > 0) {
    if (!scheme.rules.occupations.includes(profile.occupation)) {
      disqualifyingReasons.push(
        `Targeted for ${scheme.rules.occupations
          .map((o) => o.replace(/_/g, ' '))
          .join(', ')} livelihoods`
      );
    } else {
      matchedReasons.push(
        `Aligned with occupation (${profile.occupation.replace(/_/g, ' ')})`
      );
    }
  }

  // 6. Income ceiling check (skip if Ayushman 70+ universal senior override applies)
  if (scheme.rules.maxAnnualIncomeInr !== undefined && !isAyushmanSeniorOverride) {
    if (profile.annualIncomeInr > scheme.rules.maxAnnualIncomeInr) {
      disqualifyingReasons.push(
        `Annual family income exceeds ₹${scheme.rules.maxAnnualIncomeInr.toLocaleString('en-IN')} threshold`
      );
    } else {
      matchedReasons.push(
        `Household income within ₹${scheme.rules.maxAnnualIncomeInr.toLocaleString('en-IN')} limit`
      );
    }
  } else if (isAyushmanSeniorOverride) {
    matchedReasons.push(
      'Senior citizens aged 70+ qualify universally under Ayushman Vaya Vandana regardless of income'
    );
  }

  // 7. Special asset/household requirements
  if (scheme.rules.requiresLandOwnership) {
    if (profile.ownsAgriculturalLand) {
      matchedReasons.push('Cultivable agricultural landholding confirmed');
    } else if (profile.occupation === 'farmer') {
      missingOrVerifyReasons.push(
        'Requires verified cultivable land record (RoR/Khatauni) in family name'
      );
    } else {
      disqualifyingReasons.push('Requires landholding farmer family status');
    }
  }

  if (scheme.rules.requiresBplOrRation && !isAyushmanSeniorOverride) {
    if (profile.hasRationOrBplCard) {
      matchedReasons.push('BPL / Priority Ration Card confirmed');
    } else if (
      scheme.rules.maxAnnualIncomeInr !== undefined &&
      profile.annualIncomeInr <= scheme.rules.maxAnnualIncomeInr
    ) {
      missingOrVerifyReasons.push(
        'BPL/Priority Ration Card or SECC database inclusion must be verified at CSC'
      );
    } else {
      disqualifyingReasons.push('Requires BPL / Priority Ration Card eligibility');
    }
  }

  if (scheme.rules.requiresGirlChild) {
    if (profile.hasGirlChildUnder10) {
      matchedReasons.push('Household has a girl child under 10 years old');
    } else {
      disqualifyingReasons.push('Requires a girl child aged below 10 years in the family');
    }
  }

  let status: MatchStatus = 'eligible';
  if (disqualifyingReasons.length > 0) {
    status = 'ineligible';
  } else if (missingOrVerifyReasons.length > 0) {
    status = 'likely';
  }

  const score =
    status === 'eligible'
      ? 100 + matchedReasons.length * 10 + (scheme.level === 'State' ? 15 : 0)
      : status === 'likely'
      ? 50 + matchedReasons.length * 5
      : Math.max(0, matchedReasons.length * 3 - disqualifyingReasons.length * 10);

  return {
    scheme,
    status,
    matchedReasons,
    missingOrVerifyReasons,
    disqualifyingReasons,
    score,
  };
}

export function evaluateEligibility(
  profile: CitizenProfile,
  schemes: GovernmentScheme[] = GOVERNMENT_SCHEMES
): EligibilityEvaluation[] {
  return schemes
    .map((scheme) => evaluateSingleScheme(scheme, profile))
    .sort((a, b) => b.score - a.score);
}

export function summarizeEligibility(results: EligibilityEvaluation[]): {
  eligibleCount: number;
  likelyCount: number;
  ineligibleCount: number;
  topSchemeNames: string[];
} {
  const eligible = results.filter((r) => r.status === 'eligible');
  const likely = results.filter((r) => r.status === 'likely');
  const ineligible = results.filter((r) => r.status === 'ineligible');

  return {
    eligibleCount: eligible.length,
    likelyCount: likely.length,
    ineligibleCount: ineligible.length,
    topSchemeNames: [...eligible, ...likely]
      .slice(0, 5)
      .map((r) => r.scheme.shortName),
  };
}
