import { useState, type ComponentType } from 'react';
import {
  BookOpen,
  ClipboardCheck,
  FileText,
  Menu,
  MessageSquareWarning,
  Mic,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AppSection, LanguageCode } from '../types';
import { LANGUAGES } from '../data/languages';

export type QuickActionId =
  | 'check-status'
  | 'view-documents'
  | 'check-eligibility'
  | 'file-complaint'
  | 'browse-schemes';

interface QuickActionItem {
  id: QuickActionId;
  label: string;
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}

const QUICK_ACTIONS: QuickActionItem[] = [
  { id: 'check-status', label: 'Check Status', icon: ClipboardCheck },
  { id: 'view-documents', label: 'View My Documents', icon: FileText },
  { id: 'check-eligibility', label: 'Check Eligibility', icon: ShieldCheck },
  { id: 'file-complaint', label: 'File Complaint', icon: MessageSquareWarning },
  { id: 'browse-schemes', label: 'Browse Schemes', icon: BookOpen },
];

interface HeaderProps {
  activeSection: AppSection;
  activeQuickAction?: QuickActionId | null;
  language: LanguageCode;
  onNavigate: (section: AppSection) => void;
  onQuickAction: (action: QuickActionId) => void;
  onStartSpeaking: () => void;
}

export function Header({
  activeSection,
  activeQuickAction = null,
  language,
  onNavigate,
  onQuickAction,
  onStartSpeaking,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pack = LANGUAGES[language];

  const navItems: { id: AppSection; label: string }[] = [
    { id: 'voice', label: pack.nav.voice },
    { id: 'schemes', label: pack.nav.schemes },
    { id: 'eligibility', label: pack.nav.eligibility },
    { id: 'applications', label: pack.nav.applications },
    { id: 'grievances', label: pack.nav.grievances },
  ];

  const handleSelect = (section: AppSection) => {
    onNavigate(section);
    setMobileMenuOpen(false);
  };

  const handleQuickActionClick = (action: QuickActionId) => {
    onQuickAction(action);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#FAF8F4]/95 backdrop-blur-sm border-b border-[#E4DDD3] no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            handleSelect('voice');
          }}
          className="font-editorial text-xl sm:text-2xl font-semibold tracking-tight text-[#1B3B6F] whitespace-nowrap shrink-0"
        >
          VoiceSahayak
        </a>

        {/* Zone 2: 5 concise single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 lg:gap-7"
        >
          {navItems.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-[#1B3B6F]'
                    : 'text-[#525866] hover:text-[#1A1D21]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-[#1B3B6F]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={onStartSpeaking}
            className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-2.5 min-h-[40px] rounded-lg bg-[#C25314] hover:bg-[#A3430E] text-white text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{pack.nav.speakCta}</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-[#E4DDD3] bg-white text-[#1A1D21] hover:bg-[#F2EFE9] cursor-pointer"
          >
            {mobileMenuOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Quick Actions Bar */}
      <div className="border-t border-[#E4DDD3]/80 bg-[#F2EFE9]/75">
        <nav
          aria-label="Quick actions"
          data-testid="header-quick-actions"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex items-center gap-2 overflow-x-auto"
        >
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#525866] whitespace-nowrap shrink-0 pr-1">
            Quick Actions
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {QUICK_ACTIONS.map((action) => {
              const Icon = action.icon;
              const isActive = activeQuickAction === action.id;
              return (
                <button
                  key={action.id}
                  type="button"
                  data-testid={`quick-action-${action.id}`}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => handleQuickActionClick(action.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-md border text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isActive
                      ? 'border-[#1B3B6F] bg-[#1B3B6F] text-white'
                      : 'border-[#D8CFC3] bg-white text-[#1A1D21] hover:border-[#1B3B6F] hover:text-[#1B3B6F]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                  <span>{action.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-[#E4DDD3] bg-[#FAF8F4] px-4 py-3 space-y-1"
        >
          {navItems.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full text-left px-4 py-3 min-h-[44px] rounded-lg text-base font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#1B3B6F] text-white'
                    : 'text-[#1A1D21] hover:bg-[#F2EFE9]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
