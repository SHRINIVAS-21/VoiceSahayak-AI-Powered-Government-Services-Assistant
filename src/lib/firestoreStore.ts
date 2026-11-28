import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { MAX_RECENT_QUERIES, type RecentQueryItem } from './recentQueries';
import type {
  CitizenProfile,
  LanguageCode,
  SavedApplication,
  StructuredComplaint,
} from '../types';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned.length > 0 ? cleaned : `id_${Date.now()}`;
}

function clampString(value: string, max: number, fallback = ''): string {
  const trimmed = (value || '').trim();
  const base = trimmed.length > 0 ? trimmed : fallback;
  return base.slice(0, max);
}

function sanitizeHttpsUrl(url: string, fallback: string): string {
  const trimmed = (url || '').trim();
  if (trimmed.startsWith('https://') && trimmed.length >= 8 && trimmed.length <= 300) {
    return trimmed;
  }
  return fallback;
}

function sanitizeStringList(items: string[], maxItems: number): string[] {
  return (Array.isArray(items) ? items : [])
    .map((item) => String(item || '').trim().slice(0, 300))
    .filter((item) => item.length > 0)
    .slice(0, maxItems);
}

function timestampToIso(ts: unknown, fallback?: string): string {
  if (ts instanceof Timestamp) {
    return ts.toDate().toISOString();
  }
  if (typeof ts === 'string' && ts.length > 0) {
    return ts;
  }
  return fallback || new Date().toISOString();
}

export interface CloudUserProfilePayload {
  displayName: string;
  language: LanguageCode;
  largeText: boolean;
  profile: CitizenProfile;
}

export async function ensureUserProfileDoc(
  uid: string,
  payload: CloudUserProfilePayload
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const path = `users/${safeUid}`;
  const ref = doc(db, 'users', safeUid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: safeUid,
        displayName: clampString(
          payload.displayName || payload.profile.fullName,
          120,
          'Citizen'
        ),
        language: payload.language,
        largeText: Boolean(payload.largeText),
        state: clampString(payload.profile.state, 64, 'Uttar Pradesh'),
        age: Math.min(110, Math.max(1, Number(payload.profile.age) || 35)),
        gender: payload.profile.gender,
        occupation: payload.profile.occupation,
        annualIncomeInr: Math.min(
          50000000,
          Math.max(0, Number(payload.profile.annualIncomeInr) || 0)
        ),
        residence: payload.profile.residence,
        socialCategory: payload.profile.socialCategory,
        hasRationOrBplCard: Boolean(payload.profile.hasRationOrBplCard),
        ownsAgriculturalLand: Boolean(payload.profile.ownsAgriculturalLand),
        hasGirlChildUnder10: Boolean(payload.profile.hasGirlChildUnder10),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncUserProfileToFirestore(
  uid: string,
  payload: CloudUserProfilePayload
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const path = `users/${safeUid}`;
  const ref = doc(db, 'users', safeUid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await ensureUserProfileDoc(safeUid, payload);
      return;
    }
    await updateDoc(ref, {
      displayName: clampString(
        payload.displayName || payload.profile.fullName,
        120,
        'Citizen'
      ),
      language: payload.language,
      largeText: Boolean(payload.largeText),
      state: clampString(payload.profile.state, 64, 'Uttar Pradesh'),
      age: Math.min(110, Math.max(1, Number(payload.profile.age) || 35)),
      gender: payload.profile.gender,
      occupation: payload.profile.occupation,
      annualIncomeInr: Math.min(
        50000000,
        Math.max(0, Number(payload.profile.annualIncomeInr) || 0)
      ),
      residence: payload.profile.residence,
      socialCategory: payload.profile.socialCategory,
      hasRationOrBplCard: Boolean(payload.profile.hasRationOrBplCard),
      ownsAgriculturalLand: Boolean(payload.profile.ownsAgriculturalLand),
      hasGirlChildUnder10: Boolean(payload.profile.hasGirlChildUnder10),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function upsertApplicationInFirestore(
  uid: string,
  appItem: SavedApplication,
  fallbackProfile: CloudUserProfilePayload
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const safeAppId = sanitizeId(appItem.id);
  const path = `users/${safeUid}/applications/${safeAppId}`;
  const ref = doc(db, 'users', safeUid, 'applications', safeAppId);

  try {
    await ensureUserProfileDoc(safeUid, fallbackProfile);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: safeUid,
        schemeId: sanitizeId(appItem.schemeId).slice(0, 80),
        schemeName: clampString(appItem.schemeName, 200, 'Government Scheme'),
        officialPortalName: clampString(appItem.officialPortalName, 160, 'india.gov.in'),
        officialPortalUrl: sanitizeHttpsUrl(
          appItem.officialPortalUrl,
          'https://www.india.gov.in/'
        ),
        applicantName: clampString(appItem.applicantName, 120, 'Citizen Applicant'),
        state: clampString(appItem.state, 64, 'Uttar Pradesh'),
        districtVillage: clampString(appItem.districtVillage, 160, 'District'),
        mobileLast4: (appItem.mobileLast4 || '').slice(0, 4),
        aadhaarLast4: (appItem.aadhaarLast4 || '').slice(0, 4),
        bankDbtSeeded: Boolean(appItem.bankDbtSeeded),
        checkedDocumentIds: sanitizeStringList(appItem.checkedDocumentIds, 20),
        totalDocuments: Math.min(20, Math.max(0, Number(appItem.totalDocuments) || 0)),
        portalReferenceId: (appItem.portalReferenceId || '').slice(0, 80),
        status: appItem.status,
        notes: (appItem.notes || '').slice(0, 1000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (snap.data()?.status !== 'Approved / Benefit Active') {
      await updateDoc(ref, {
        portalReferenceId: (appItem.portalReferenceId || '').slice(0, 80),
        status: appItem.status,
        notes: (appItem.notes || '').slice(0, 1000),
        checkedDocumentIds: sanitizeStringList(appItem.checkedDocumentIds, 20),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteApplicationInFirestore(
  uid: string,
  applicationId: string
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const safeAppId = sanitizeId(applicationId);
  const path = `users/${safeUid}/applications/${safeAppId}`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'applications', safeAppId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertComplaintInFirestore(
  uid: string,
  complaint: StructuredComplaint,
  fallbackProfile: CloudUserProfilePayload
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const safeId = sanitizeId(complaint.id);
  const path = `users/${safeUid}/complaints/${safeId}`;
  const ref = doc(db, 'users', safeUid, 'complaints', safeId);

  try {
    await ensureUserProfileDoc(safeUid, fallbackProfile);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: safeUid,
        language: complaint.language,
        citizenName: clampString(complaint.citizenName, 120, 'Citizen Applicant'),
        stateDistrict: clampString(complaint.stateDistrict, 160, 'India'),
        spokenIssue: clampString(complaint.spokenIssue, 2500, 'Public grievance'),
        category: clampString(complaint.category, 120, 'Public Service Grievance'),
        department: clampString(complaint.department, 200, 'Concerned Department'),
        recommendedPortalName: clampString(
          complaint.recommendedPortalName,
          200,
          'CPGRAMS'
        ),
        recommendedPortalUrl: sanitizeHttpsUrl(
          complaint.recommendedPortalUrl,
          'https://pgportal.gov.in/'
        ),
        helpline: clampString(complaint.helpline, 80, '1967'),
        formalSubject: clampString(complaint.formalSubject, 250, 'Grievance Petition'),
        formalLetter: clampString(complaint.formalLetter, 5000, 'Formal complaint'),
        regionalSummary: clampString(
          complaint.regionalSummary,
          2000,
          'Structured grievance summary'
        ),
        requiredAttachments: sanitizeStringList(complaint.requiredAttachments, 15),
        submissionSteps: sanitizeStringList(complaint.submissionSteps, 15),
        portalRegistrationNumber: (complaint.portalRegistrationNumber || '').slice(0, 80),
        status: complaint.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (snap.data()?.status !== 'Escalated / Resolved') {
      await updateDoc(ref, {
        formalLetter: clampString(complaint.formalLetter, 5000, 'Formal complaint'),
        portalRegistrationNumber: (complaint.portalRegistrationNumber || '').slice(0, 80),
        status: complaint.status,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteComplaintInFirestore(
  uid: string,
  complaintId: string
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const safeId = sanitizeId(complaintId);
  const path = `users/${safeUid}/complaints/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'complaints', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addRecentQueryInFirestore(
  uid: string,
  item: RecentQueryItem,
  fallbackProfile: CloudUserProfilePayload
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const safeId = sanitizeId(item.id);
  const path = `users/${safeUid}/recentQueries/${safeId}`;
  const ref = doc(db, 'users', safeUid, 'recentQueries', safeId);

  try {
    await ensureUserProfileDoc(safeUid, fallbackProfile);
    await setDoc(ref, {
      uid: safeUid,
      text: clampString(item.text, 500, 'Scheme query'),
      language: item.language,
      source: item.source,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteRecentQueryInFirestore(
  uid: string,
  queryId: string
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const safeId = sanitizeId(queryId);
  const path = `users/${safeUid}/recentQueries/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'recentQueries', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeUserWorkspace(
  uid: string,
  callbacks: {
    onProfile: (data: {
      language: LanguageCode;
      largeText: boolean;
      profile: CitizenProfile;
    }) => void;
    onApplications: (apps: SavedApplication[]) => void;
    onComplaints: (complaints: StructuredComplaint[]) => void;
    onRecentQueries: (items: RecentQueryItem[]) => void;
    onError: (err: Error) => void;
  }
): Unsubscribe {
  const safeUid = sanitizeId(uid);
  const unsubs: Unsubscribe[] = [];

  const userPath = `users/${safeUid}`;
  unsubs.push(
    onSnapshot(
      doc(db, 'users', safeUid),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        callbacks.onProfile({
          language: d.language as LanguageCode,
          largeText: Boolean(d.largeText),
          profile: {
            fullName: typeof d.displayName === 'string' ? d.displayName : '',
            state: typeof d.state === 'string' ? d.state : 'Uttar Pradesh',
            age: Number(d.age) || 42,
            gender: d.gender || 'male',
            occupation: d.occupation || 'farmer',
            annualIncomeInr: Number(d.annualIncomeInr) || 120000,
            residence: d.residence || 'rural',
            socialCategory: d.socialCategory || 'obc',
            hasRationOrBplCard: Boolean(d.hasRationOrBplCard),
            ownsAgriculturalLand: Boolean(d.ownsAgriculturalLand),
            hasGirlChildUnder10: Boolean(d.hasGirlChildUnder10),
          },
        });
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, userPath);
        } catch (wrapped) {
          callbacks.onError(wrapped as Error);
        }
      }
    )
  );

  const appsPath = `users/${safeUid}/applications`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', safeUid, 'applications'), where('uid', '==', safeUid)),
      (snap) => {
        const rows: SavedApplication[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              schemeId: String(data.schemeId || ''),
              schemeName: String(data.schemeName || ''),
              officialPortalName: String(data.officialPortalName || ''),
              officialPortalUrl: String(data.officialPortalUrl || ''),
              applicantName: String(data.applicantName || ''),
              state: String(data.state || ''),
              districtVillage: String(data.districtVillage || ''),
              mobileLast4: String(data.mobileLast4 || ''),
              aadhaarLast4: String(data.aadhaarLast4 || ''),
              bankDbtSeeded: Boolean(data.bankDbtSeeded),
              checkedDocumentIds: Array.isArray(data.checkedDocumentIds)
                ? data.checkedDocumentIds.map(String)
                : [],
              totalDocuments: Number(data.totalDocuments) || 0,
              portalReferenceId: String(data.portalReferenceId || ''),
              status: data.status,
              notes: String(data.notes || ''),
              updatedAt: timestampToIso(data.updatedAt).slice(0, 10),
            };
          })
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        callbacks.onApplications(rows);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, appsPath);
        } catch (wrapped) {
          callbacks.onError(wrapped as Error);
        }
      }
    )
  );

  const complaintsPath = `users/${safeUid}/complaints`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', safeUid, 'complaints'), where('uid', '==', safeUid)),
      (snap) => {
        const rows: StructuredComplaint[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              createdAt: timestampToIso(data.createdAt).slice(0, 10),
              language: (data.language as LanguageCode) || 'en',
              citizenName: String(data.citizenName || ''),
              stateDistrict: String(data.stateDistrict || ''),
              spokenIssue: String(data.spokenIssue || ''),
              category: String(data.category || ''),
              department: String(data.department || ''),
              recommendedPortalName: String(data.recommendedPortalName || ''),
              recommendedPortalUrl: String(data.recommendedPortalUrl || ''),
              helpline: String(data.helpline || ''),
              formalSubject: String(data.formalSubject || ''),
              formalLetter: String(data.formalLetter || ''),
              regionalSummary: String(data.regionalSummary || ''),
              requiredAttachments: Array.isArray(data.requiredAttachments)
                ? data.requiredAttachments.map(String)
                : [],
              submissionSteps: Array.isArray(data.submissionSteps)
                ? data.submissionSteps.map(String)
                : [],
              portalRegistrationNumber: String(data.portalRegistrationNumber || ''),
              status: data.status,
            };
          })
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        callbacks.onComplaints(rows);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, complaintsPath);
        } catch (wrapped) {
          callbacks.onError(wrapped as Error);
        }
      }
    )
  );

  const queriesPath = `users/${safeUid}/recentQueries`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', safeUid, 'recentQueries'), where('uid', '==', safeUid)),
      (snap) => {
        const rows: RecentQueryItem[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              text: String(data.text || ''),
              language: (data.language as LanguageCode) || 'en',
              source:
                data.source === 'voice' ||
                data.source === 'transcribe' ||
                data.source === 'typed'
                  ? data.source
                  : 'voice',
              createdAt: timestampToIso(data.createdAt),
            };
          })
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, MAX_RECENT_QUERIES);
        callbacks.onRecentQueries(rows);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, queriesPath);
        } catch (wrapped) {
          callbacks.onError(wrapped as Error);
        }
      }
    )
  );

  return () => {
    unsubs.forEach((fn) => fn());
  };
}
