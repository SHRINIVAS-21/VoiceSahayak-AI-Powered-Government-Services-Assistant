export type LanguageCode = 'en' | 'hi' | 'te' | 'ta' | 'bn' | 'mr';

export type AppSection =
  | 'voice'
  | 'schemes'
  | 'eligibility'
  | 'applications'
  | 'grievances';

export type SchemeCategory =
  | 'Agriculture'
  | 'Healthcare'
  | 'Housing'
  | 'Pension & Elderly'
  | 'Women & Child'
  | 'Business & Credit'
  | 'Education'
  | 'Employment';

export type OccupationType =
  | 'farmer'
  | 'daily_wage'
  | 'small_business'
  | 'street_vendor'
  | 'artisan'
  | 'student'
  | 'homemaker'
  | 'salaried'
  | 'retired_unemployed';

export type ResidenceType = 'rural' | 'urban';
export type GenderType = 'female' | 'male' | 'other';
export type SocialCategory = 'general' | 'obc' | 'sc' | 'st' | 'ews';

export interface DocumentRequirement {
  id: string;
  name: string;
  required: boolean;
  whereToGet: string;
}

export interface GovernmentScheme {
  id: string;
  name: string;
  shortName: string;
  ministry: string;
  level: 'Central' | 'State';
  states: string[]; // ['All'] for nationwide
  category: SchemeCategory;
  benefitHeadline: string;
  annualBenefitEstimateInr: number;
  summary: string;
  eligibilitySummary: string;
  officialPortalUrl: string;
  officialPortalName: string;
  helpline: string;
  documents: DocumentRequirement[];
  applicationSteps: string[];
  keywords: string[];
  rules: {
    minAge?: number;
    maxAge?: number;
    maxAnnualIncomeInr?: number;
    occupations?: OccupationType[];
    residence?: ResidenceType[];
    genders?: GenderType[];
    socialCategories?: SocialCategory[];
    requiresLandOwnership?: boolean;
    requiresBplOrRation?: boolean;
    requiresGirlChild?: boolean;
  };
}

export interface CitizenProfile {
  fullName: string;
  state: string;
  age: number;
  gender: GenderType;
  occupation: OccupationType;
  annualIncomeInr: number;
  residence: ResidenceType;
  socialCategory: SocialCategory;
  hasRationOrBplCard: boolean;
  ownsAgriculturalLand: boolean;
  hasGirlChildUnder10: boolean;
}

export type MatchStatus = 'eligible' | 'likely' | 'ineligible';

export interface EligibilityEvaluation {
  scheme: GovernmentScheme;
  status: MatchStatus;
  matchedReasons: string[];
  missingOrVerifyReasons: string[];
  disqualifyingReasons: string[];
  score: number;
}

export interface RetrievedSource {
  id: string;
  shortName: string;
  name: string;
  ministry: string;
  officialPortalUrl: string;
  officialPortalName: string;
  helpline: string;
  relevanceScore: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  language: LanguageCode;
  timestamp: string;
  modelUsed?: string;
  usedThinkingMode?: boolean;
  sources?: RetrievedSource[];
  suggestedSchemeIds?: string[];
  error?: boolean;
  paidKeyRequired?: boolean;
}

export type ApplicationStatus =
  | 'Draft Prepared'
  | 'Documents Ready'
  | 'Submitted at Portal / CSC'
  | 'Under Official Review'
  | 'Approved / Benefit Active';

export interface SavedApplication {
  id: string;
  schemeId: string;
  schemeName: string;
  officialPortalName: string;
  officialPortalUrl: string;
  applicantName: string;
  state: string;
  districtVillage: string;
  mobileLast4: string;
  aadhaarLast4: string;
  bankDbtSeeded: boolean;
  checkedDocumentIds: string[];
  totalDocuments: number;
  portalReferenceId: string;
  status: ApplicationStatus;
  notes: string;
  updatedAt: string;
}

export interface GrievancePortalInfo {
  id: string;
  name: string;
  url: string;
  helpline: string;
  handles: string;
  submissionSteps: string[];
}

export interface StructuredComplaint {
  id: string;
  createdAt: string;
  language: LanguageCode;
  citizenName: string;
  stateDistrict: string;
  spokenIssue: string;
  category: string;
  department: string;
  recommendedPortalName: string;
  recommendedPortalUrl: string;
  helpline: string;
  formalSubject: string;
  formalLetter: string;
  regionalSummary: string;
  requiredAttachments: string[];
  submissionSteps: string[];
  portalRegistrationNumber: string;
  status: 'Draft Ready' | 'Filed on Official Portal' | 'Escalated / Resolved';
}

export interface TrackingPortalGuide {
  id: string;
  portalName: string;
  schemeGroup: string;
  officialUrl: string;
  helpline: string;
  identifierNeeded: string;
  lookupSteps: string[];
  statusMeanings: {
    code: string;
    meaning: string;
    nextAction: string;
  }[];
}
