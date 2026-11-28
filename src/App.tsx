/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { Cloud, LogIn, LogOut, X } from 'lucide-react';
import { Header, type QuickActionId } from './components/Header';
import { VoiceDeskView } from './components/VoiceDeskView';
import { SchemesView } from './components/SchemesView';
import { EligibilityView } from './components/EligibilityView';
import { ApplicationsView } from './components/ApplicationsView';
import { GrievanceView } from './components/GrievanceView';
import { WisprFlowTool } from './components/WisprFlowTool';
import { useAuth } from './context/AuthContext';
import {
  addRecentQueryInFirestore,
  deleteApplicationInFirestore,
  deleteComplaintInFirestore,
  deleteRecentQueryInFirestore,
  ensureUserProfileDoc,
  subscribeUserWorkspace,
  syncUserProfileToFirestore,
  upsertApplicationInFirestore,
  upsertComplaintInFirestore,
} from './lib/firestoreStore';
import {
  addRecentQuery,
  removeRecentQuery,
  type RecentQueryItem,
} from './lib/recentQueries';
import {
  loadApplications,
  loadComplaints,
  loadLanguage,
  loadLargeText,
  loadProfile,
  loadRecentQueries,
  saveApplications,
  saveComplaints,
  saveLanguage,
  saveLargeText,
  saveProfile,
  saveRecentQueries,
} from './lib/storage';
import { LANGUAGE_LIST, LANGUAGES } from './data/languages';
import type {
  AppSection,
  CitizenProfile,
  LanguageCode,
  SavedApplication,
  StructuredComplaint,
} from './types';

export default function App() {
  const {
    user,
    authReady,
    isSigningIn,
    authError,
    signInWithGoogle,
    signOutUser,
    clearAuthError,
  } = useAuth();

  const [activeSection, setActiveSection] = useState<AppSection>('voice');
  const [language, setLanguage] = useState<LanguageCode>(() => loadLanguage());
  const [largeText, setLargeText] = useState<boolean>(() => loadLargeText());
  const [profile, setProfile] = useState<CitizenProfile>(() => loadProfile());
  const [applications, setApplications] = useState<SavedApplication[]>(() =>
    loadApplications()
  );
  const [complaints, setComplaints] = useState<StructuredComplaint[]>(() =>
    loadComplaints()
  );
  const [recentQueries, setRecentQueries] = useState<RecentQueryItem[]>(() =>
    loadRecentQueries()
  );
  const [pendingAppSchemeId, setPendingAppSchemeId] = useState<string | null>(
    null
  );
  const [applicationsSubTab, setApplicationsSubTab] = useState<
    'prepare' | 'track'
  >('prepare');
  const [voiceFocusTrigger, setVoiceFocusTrigger] = useState(0);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);

  const pack = LANGUAGES[language];
  const isCloudVerified = Boolean(authReady && user && user.emailVerified);

  // Keep latest profile/preferences accessible to async cloud bootstrap without re-subscribing
  const latestStateRef = useRef({ language, largeText, profile });
  latestStateRef.current = { language, largeText, profile };

  useEffect(() => {
    document.documentElement.classList.toggle('large-text-mode', largeText);
  }, [largeText]);

  // Attach Firestore real-time listeners strictly after authReady && user && emailVerified
  useEffect(() => {
    if (!isCloudVerified || !user) return;

    let unsub: (() => void) | undefined;
    let cancelled = false;

    const bootstrap = async () => {
      try {
        const snapshot = latestStateRef.current;
        await ensureUserProfileDoc(user.uid, {
          displayName: user.displayName || snapshot.profile.fullName || 'Citizen',
          language: snapshot.language,
          largeText: snapshot.largeText,
          profile: snapshot.profile,
        });

        if (cancelled) return;

        unsub = subscribeUserWorkspace(user.uid, {
          onProfile: (cloudData) => {
            setLanguage(cloudData.language);
            saveLanguage(cloudData.language);
            setLargeText(cloudData.largeText);
            saveLargeText(cloudData.largeText);
            setProfile(cloudData.profile);
            saveProfile(cloudData.profile);
          },
          onApplications: (cloudApps) => {
            if (cloudApps.length > 0) {
              setApplications(cloudApps);
              saveApplications(cloudApps);
            }
          },
          onComplaints: (cloudComplaints) => {
            if (cloudComplaints.length > 0) {
              setComplaints(cloudComplaints);
              saveComplaints(cloudComplaints);
            }
          },
          onRecentQueries: (cloudQueries) => {
            if (cloudQueries.length > 0) {
              setRecentQueries(cloudQueries);
              saveRecentQueries(cloudQueries);
            }
          },
          onError: (err) => {
            if (err.message.toLowerCase().includes('quota exceeded')) {
              setCloudNotice(
                'Cloud sync daily quota reached. Your changes continue saving locally on this device.'
              );
            } else {
              setCloudNotice(
                'Cloud sync paused temporarily. Your changes continue saving locally on this device.'
              );
            }
          },
        });
      } catch {
        if (!cancelled) {
          setCloudNotice(
            'Signed in, but cloud sync could not initialize yet. Local storage remains active.'
          );
        }
      }
    };

    void bootstrap();

    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [isCloudVerified, user]);

  const currentCloudProfilePayload = (
    override?: Partial<{
      language: LanguageCode;
      largeText: boolean;
      profile: CitizenProfile;
    }>
  ) => ({
    displayName:
      user?.displayName ||
      override?.profile?.fullName ||
      profile.fullName ||
      'Citizen',
    language: override?.language ?? language,
    largeText: override?.largeText ?? largeText,
    profile: override?.profile ?? profile,
  });

  const handleChangeLanguage = (nextLang: LanguageCode) => {
    setLanguage(nextLang);
    saveLanguage(nextLang);
    if (isCloudVerified && user) {
      void syncUserProfileToFirestore(
        user.uid,
        currentCloudProfilePayload({ language: nextLang })
      ).catch(() => {
        setCloudNotice('Could not sync language preference to cloud right now.');
      });
    }
  };

  const handleToggleLargeText = (enabled: boolean) => {
    setLargeText(enabled);
    saveLargeText(enabled);
    if (isCloudVerified && user) {
      void syncUserProfileToFirestore(
        user.uid,
        currentCloudProfilePayload({ largeText: enabled })
      ).catch(() => {
        setCloudNotice('Could not sync text preference to cloud right now.');
      });
    }
  };

  const handleSaveProfile = (nextProfile: CitizenProfile) => {
    setProfile(nextProfile);
    saveProfile(nextProfile);
    if (isCloudVerified && user) {
      void syncUserProfileToFirestore(
        user.uid,
        currentCloudProfilePayload({ profile: nextProfile })
      ).catch(() => {
        setCloudNotice('Saved profile locally; cloud sync will retry later.');
      });
    }
  };

  const handleSaveApplications = (nextApps: SavedApplication[]) => {
    const prevIds = new Set(applications.map((a) => a.id));
    const nextIds = new Set(nextApps.map((a) => a.id));

    setApplications(nextApps);
    saveApplications(nextApps);

    if (isCloudVerified && user) {
      const payload = currentCloudProfilePayload();
      // Sync removed items
      for (const id of prevIds) {
        if (!nextIds.has(id)) {
          void deleteApplicationInFirestore(user.uid, id).catch(() => {});
        }
      }
      // Sync newly added or updated items
      for (const appItem of nextApps) {
        const prev = applications.find((a) => a.id === appItem.id);
        if (!prev || JSON.stringify(prev) !== JSON.stringify(appItem)) {
          void upsertApplicationInFirestore(user.uid, appItem, payload).catch(
            () => {
              setCloudNotice(
                'Saved application packet locally; cloud sync encountered an error.'
              );
            }
          );
        }
      }
    }
  };

  const handleSaveComplaints = (nextComplaints: StructuredComplaint[]) => {
    const prevIds = new Set(complaints.map((c) => c.id));
    const nextIds = new Set(nextComplaints.map((c) => c.id));

    setComplaints(nextComplaints);
    saveComplaints(nextComplaints);

    if (isCloudVerified && user) {
      const payload = currentCloudProfilePayload();
      for (const id of prevIds) {
        if (!nextIds.has(id)) {
          void deleteComplaintInFirestore(user.uid, id).catch(() => {});
        }
      }
      for (const item of nextComplaints) {
        const prev = complaints.find((c) => c.id === item.id);
        if (!prev || JSON.stringify(prev) !== JSON.stringify(item)) {
          void upsertComplaintInFirestore(user.uid, item, payload).catch(() => {
            setCloudNotice(
              'Saved complaint draft locally; cloud sync encountered an error.'
            );
          });
        }
      }
    }
  };

  const handleAddRecentQuery = (entry: {
    text: string;
    language: LanguageCode;
    source: 'voice' | 'transcribe' | 'typed';
  }) => {
    const nextList = addRecentQuery(recentQueries, entry);
    setRecentQueries(nextList);
    saveRecentQueries(nextList);

    if (isCloudVerified && user && nextList.length > 0) {
      const newest = nextList[0];
      void addRecentQueryInFirestore(
        user.uid,
        newest,
        currentCloudProfilePayload()
      ).catch(() => {});
    }
  };

  const handleRemoveRecentQuery = (id: string) => {
    const nextList = removeRecentQuery(recentQueries, id);
    setRecentQueries(nextList);
    saveRecentQueries(nextList);

    if (isCloudVerified && user) {
      void deleteRecentQueryInFirestore(user.uid, id).catch(() => {});
    }
  };

  const handleClearRecentQueries = () => {
    const prevItems = recentQueries;
    setRecentQueries([]);
    saveRecentQueries([]);

    if (isCloudVerified && user) {
      for (const item of prevItems) {
        void deleteRecentQueryInFirestore(user.uid, item.id).catch(() => {});
      }
    }
  };

  const handleOpenSchemeApplication = (schemeId: string) => {
    setPendingAppSchemeId(schemeId);
    setApplicationsSubTab('prepare');
    setActiveSection('applications');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigate = (section: AppSection) => {
    setActiveSection(section);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickAction = (action: QuickActionId) => {
    switch (action) {
      case 'check-status':
        setPendingAppSchemeId(null);
        setApplicationsSubTab('track');
        setActiveSection('applications');
        break;
      case 'view-documents':
        setApplicationsSubTab('prepare');
        setActiveSection('applications');
        break;
      case 'check-eligibility':
        setActiveSection('eligibility');
        break;
      case 'file-complaint':
        setActiveSection('grievances');
        break;
      case 'browse-schemes':
        setActiveSection('schemes');
        break;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeQuickAction: QuickActionId | null =
    activeSection === 'applications'
      ? applicationsSubTab === 'track'
        ? 'check-status'
        : 'view-documents'
      : activeSection === 'eligibility'
        ? 'check-eligibility'
        : activeSection === 'grievances'
          ? 'file-complaint'
          : activeSection === 'schemes'
            ? 'browse-schemes'
            : null;

  const handleStartSpeaking = () => {
    setActiveSection('voice');
    setVoiceFocusTrigger((prev) => prev + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeNotice = authError || cloudNotice;

  return (
    <div id="top" className="min-h-screen flex flex-col bg-[#FAF8F4] text-[#1A1D21]">
      <Header
        activeSection={activeSection}
        activeQuickAction={activeQuickAction}
        language={language}
        onNavigate={handleNavigate}
        onQuickAction={handleQuickAction}
        onStartSpeaking={handleStartSpeaking}
      />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {/* Global Workspace Accessibility & Account Bar */}
        <section
          aria-label="Language, accessibility, and account settings"
          className="flex flex-wrap items-center justify-between gap-4 pb-5 mb-6 border-b border-[#E4DDD3] no-print"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[#525866] mr-1">
              {pack.labels.language}:
            </span>
            <div
              role="group"
              aria-label="Select spoken and display language"
              className="flex flex-wrap items-center gap-1 p-1 bg-[#F2EFE9] rounded-lg"
            >
              {LANGUAGE_LIST.map((item) => {
                const active = item.code === language;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => handleChangeLanguage(item.code)}
                    aria-pressed={active}
                    className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1B3B6F] text-white'
                        : 'text-[#1A1D21] hover:bg-white/70'
                    }`}
                  >
                    {item.nativeName}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[#525866]">
                {pack.labels.textSize}:
              </span>
              <div
                role="group"
                aria-label="Reading text size"
                className="inline-flex items-center gap-1 p-1 bg-[#F2EFE9] rounded-lg"
              >
                <button
                  type="button"
                  onClick={() => handleToggleLargeText(false)}
                  aria-pressed={!largeText}
                  className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                    !largeText ? 'bg-white text-[#1A1D21] shadow-xs' : 'text-[#525866]'
                  }`}
                >
                  {pack.labels.normalText}
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleLargeText(true)}
                  aria-pressed={largeText}
                  className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                    largeText ? 'bg-white text-[#1A1D21] shadow-xs' : 'text-[#525866]'
                  }`}
                >
                  {pack.labels.largeText}
                </button>
              </div>
            </div>

            <span className="hidden sm:inline-block h-5 w-px bg-[#E4DDD3]" aria-hidden="true" />

            {/* Firebase Google Auth Control */}
            {user ? (
              <div className="inline-flex items-center gap-2.5 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[#15693E] font-medium">
                  <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="max-w-[140px] truncate">
                    {user.displayName || user.email || 'Signed in'}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-[#E4DDD3] bg-white hover:bg-[#F2EFE9] text-[#1A1D21] font-medium whitespace-nowrap transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sign out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-testid="google-signin-btn"
                disabled={isSigningIn}
                onClick={() => void signInWithGoogle()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[36px] rounded-lg border border-[#D8CFC3] bg-white hover:bg-[#F2EFE9] text-xs font-medium text-[#1B3B6F] whitespace-nowrap transition-colors disabled:opacity-60 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isSigningIn ? 'Signing in...' : 'Sign in to Sync'}</span>
              </button>
            )}
          </div>
        </section>

        {activeNotice && (
          <div
            role="status"
            className="mb-6 px-4 py-2.5 rounded-lg bg-[#FDF4ED] border border-[#F3D2BC] text-xs text-[#8C3B0C] flex items-center justify-between gap-3 no-print"
          >
            <span>{activeNotice}</span>
            <button
              type="button"
              aria-label="Dismiss notice"
              onClick={() => {
                clearAuthError();
                setCloudNotice(null);
              }}
              className="p-1 text-[#8C3B0C] hover:opacity-75 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {activeSection === 'voice' && (
          <VoiceDeskView
            language={language}
            profile={profile}
            autoFocusTrigger={voiceFocusTrigger}
            recentQueries={recentQueries}
            onAddRecentQuery={handleAddRecentQuery}
            onRemoveRecentQuery={handleRemoveRecentQuery}
            onClearRecentQueries={handleClearRecentQueries}
            onOpenSchemeApplication={handleOpenSchemeApplication}
            onNavigate={handleNavigate}
          />
        )}

        {activeSection === 'schemes' && (
          <SchemesView
            language={language}
            onStartApplication={handleOpenSchemeApplication}
            onGoToEligibility={() => handleNavigate('eligibility')}
          />
        )}

        {activeSection === 'eligibility' && (
          <EligibilityView
            language={language}
            profile={profile}
            onSaveProfile={handleSaveProfile}
            onStartApplication={handleOpenSchemeApplication}
          />
        )}

        {activeSection === 'applications' && (
          <ApplicationsView
            language={language}
            profile={profile}
            initialSchemeId={pendingAppSchemeId}
            activeSubTab={applicationsSubTab}
            onSubTabChange={setApplicationsSubTab}
            applications={applications}
            onSaveApplications={handleSaveApplications}
          />
        )}

        {activeSection === 'grievances' && (
          <GrievanceView
            language={language}
            profile={profile}
            complaints={complaints}
            onSaveComplaints={handleSaveComplaints}
          />
        )}
      </main>

      <footer className="mt-16 pb-20 sm:pb-16 border-t border-[#E4DDD3] bg-[#F2EFE9]/60 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#525866]">
          <div className="space-y-1">
            <p className="font-editorial text-base font-semibold text-[#1B3B6F]">
              VoiceSahayak
            </p>
            <p>
              Citizen assistance tool guiding users to official Indian government portals (.gov.in / .nic.in) and Common Service Centres (CSC).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => handleNavigate('schemes')}
              className="hover:text-[#1A1D21] cursor-pointer"
            >
              Verified Schemes
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('eligibility')}
              className="hover:text-[#1A1D21] cursor-pointer"
            >
              Eligibility Checker
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('applications')}
              className="hover:text-[#1A1D21] cursor-pointer"
            >
              Tracking Guides
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('grievances')}
              className="hover:text-[#1A1D21] cursor-pointer"
            >
              Grievance Support
            </button>
          </div>
        </div>
      </footer>

      {/* Always-accessible Wispr Flow floating any-language dictation & scheme checker */}
      <WisprFlowTool
        language={language}
        profile={profile}
        onOpenSchemeApplication={handleOpenSchemeApplication}
        onRecordRecentQuery={handleAddRecentQuery}
      />
    </div>
  );
}
