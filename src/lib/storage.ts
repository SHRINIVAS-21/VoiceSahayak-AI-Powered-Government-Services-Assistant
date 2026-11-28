import type {
  CitizenProfile,
  LanguageCode,
  SavedApplication,
  StructuredComplaint,
} from '../types';
import { MAX_RECENT_QUERIES, type RecentQueryItem } from './recentQueries';

const KEYS = {
  language: 'voicesahayak_language_v1',
  largeText: 'voicesahayak_large_text_v1',
  profile: 'voicesahayak_profile_v1',
  applications: 'voicesahayak_applications_v1',
  complaints: 'voicesahayak_complaints_v1',
  recentQueries: 'voicesahayak_recent_queries_v1',
};

export const DEFAULT_PROFILE: CitizenProfile = {
  fullName: '',
  state: 'Uttar Pradesh',
  age: 42,
  gender: 'male',
  occupation: 'farmer',
  annualIncomeInr: 120000,
  residence: 'rural',
  socialCategory: 'obc',
  hasRationOrBplCard: true,
  ownsAgriculturalLand: true,
  hasGirlChildUnder10: false,
};

export const INITIAL_SAMPLE_APPLICATIONS: SavedApplication[] = [
  {
    id: 'app-sample-pmkisan',
    schemeId: 'pm-kisan',
    schemeName: 'Pradhan Mantri Kisan Samman Nidhi (PM-KISAN)',
    officialPortalName: 'pmkisan.gov.in',
    officialPortalUrl: 'https://pmkisan.gov.in/',
    applicantName: 'Sample Draft — Farmer Family',
    state: 'Uttar Pradesh',
    districtVillage: 'Barabanki / Dewa Block',
    mobileLast4: '4821',
    aadhaarLast4: '7390',
    bankDbtSeeded: true,
    checkedDocumentIds: ['aadhaar', 'land-ror', 'bank-dbt'],
    totalDocuments: 4,
    portalReferenceId: 'UP2026PMK88412',
    status: 'Documents Ready',
    notes: 'Pending biometric e-KYC verification at nearest CSC Jan Seva Kendra.',
    updatedAt: '2026-11-26',
  },
];

export const INITIAL_SAMPLE_COMPLAINTS: StructuredComplaint[] = [
  {
    id: 'grv-sample-1',
    createdAt: '2026-11-24',
    language: 'en',
    citizenName: 'Sample Citizen Draft',
    stateDistrict: 'Andhra Pradesh — Guntur District',
    spokenIssue:
      'PM-KISAN installment has not been credited for the past 2 cycles even though e-KYC was completed at the village secretariat.',
    category: 'DBT Installment Delay',
    department: 'Department of Agriculture & Farmers Welfare',
    recommendedPortalName: 'PM-KISAN & Krishi Rakshak Farmer Helpdesk',
    recommendedPortalUrl: 'https://pmkisan.gov.in/Grievance.aspx',
    helpline: '155261 / 14447',
    formalSubject:
      'Request for Verification and Release of Pending PM-KISAN Installments After e-KYC Completion',
    formalLetter:
      'To,\nThe Nodal Officer — PM-KISAN,\nDepartment of Agriculture & Farmers Welfare,\nGuntur District, Andhra Pradesh.\n\nSubject: Request for Verification and Release of Pending PM-KISAN Installments After e-KYC Completion.\n\nRespected Sir/Madam,\nI am a registered small farmer under PM-KISAN ([Registration Number]). Although I have completed my Aadhaar e-KYC at the Village Secretariat and my bank account is active, my last two installments have not been credited.\n\nI kindly request your office to inspect my Land Seeding and NPCI/DBT account mapping status and release the pending installments at the earliest.\n\nThanking you,\nSample Citizen Draft\nGuntur District, Andhra Pradesh',
    regionalSummary:
      'This formal petition requests the District Agriculture Officer to verify your land seeding and Aadhaar-bank DBT mapping and release your two delayed PM-KISAN installments.',
    requiredAttachments: [
      'Screenshot of PM-KISAN "Know Your Status" page',
      'Copy of Aadhaar-seeded bank passbook first page',
      'Pattadar Passbook / Land Record copy',
    ],
    submissionSteps: [
      'Open pmkisan.gov.in and select "Help Desk / Query Form" or call toll-free 155261.',
      'Enter your Registration Number or Aadhaar-linked Mobile Number.',
      'Paste the formal letter above and note the Grievance Token Number.',
    ],
    portalRegistrationNumber: 'PMK-GRV-2026-1094',
    status: 'Draft Ready',
  },
];

function safeRead<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLanguage(): LanguageCode {
  return safeRead<LanguageCode>(KEYS.language, 'en');
}

export function saveLanguage(lang: LanguageCode): void {
  safeWrite(KEYS.language, lang);
}

export function loadLargeText(): boolean {
  return safeRead<boolean>(KEYS.largeText, false);
}

export function saveLargeText(enabled: boolean): void {
  safeWrite(KEYS.largeText, enabled);
}

export function loadProfile(): CitizenProfile {
  return safeRead<CitizenProfile>(KEYS.profile, DEFAULT_PROFILE);
}

export function saveProfile(profile: CitizenProfile): void {
  safeWrite(KEYS.profile, profile);
}

export function loadApplications(): SavedApplication[] {
  return safeRead<SavedApplication[]>(KEYS.applications, INITIAL_SAMPLE_APPLICATIONS);
}

export function saveApplications(apps: SavedApplication[]): void {
  safeWrite(KEYS.applications, apps);
}

export function loadComplaints(): StructuredComplaint[] {
  return safeRead<StructuredComplaint[]>(KEYS.complaints, INITIAL_SAMPLE_COMPLAINTS);
}

export function saveComplaints(complaints: StructuredComplaint[]): void {
  safeWrite(KEYS.complaints, complaints);
}

export function loadRecentQueries(): RecentQueryItem[] {
  const raw = safeRead<unknown>(KEYS.recentQueries, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is RecentQueryItem =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as RecentQueryItem).id === 'string' &&
        typeof (item as RecentQueryItem).text === 'string' &&
        (item as RecentQueryItem).text.trim().length > 0
    )
    .slice(0, MAX_RECENT_QUERIES);
}

export function saveRecentQueries(items: RecentQueryItem[]): void {
  safeWrite(KEYS.recentQueries, items.slice(0, MAX_RECENT_QUERIES));
}

