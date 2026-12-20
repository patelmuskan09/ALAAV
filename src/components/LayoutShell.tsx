import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  Menu,
  Moon,
  RefreshCw,
  Sun,
  UserX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { ConnectionStatus } from '../types/alaav';
import type { ThemeMode } from '../hooks/useTheme';

export type NavSection = 'overview' | 'shelters' | 'turnaways' | 'alerts';

interface LayoutShellProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  unacknowledgedAlertsCount: number;
  connectionStatus: ConnectionStatus;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onRefresh: () => void | Promise<void>;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'shelters', label: 'Shelters', icon: Building2 },
  { id: 'turnaways', label: 'Turn-away Records', icon: UserX },
  { id: 'alerts', label: 'Alerts', icon: AlertTriangle },
];

const SECTION_META: Record<NavSection, { title: string; subtitle: string }> = {
  overview: {
    title: 'Overview',
    subtitle: 'City shelter network & live SMS operations',
  },
  shelters: {
    title: 'Shelters',
    subtitle: 'Capacity status, bed verification & caretaker roster',
  },
  turnaways: {
    title: 'Turn-away Records',
    subtitle: 'Unmet demand reports & overflow patterns',
  },
  alerts: {
    title: 'Alerts',
    subtitle: 'Cold-wave capacity escalations & acknowledgements',
  },
};

function AlaavBrandMark() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="28" height="28" rx="8" className="fill-teal-500/15" />
      <rect
        x="0.5"
        y="0.5"
        width="27"
        height="27"
        rx="7.5"
        className="stroke-teal-400/25"
      />
      <path
        d="M5 12.5L14 5.5L23 12.5V21.5C23 22.0523 22.5523 22.5 22 22.5H6C5.44772 22.5 5 22.0523 5 21.5V12.5Z"
        className="stroke-teal-400"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="M14 19.5C16.2091 19.5 18 17.85 18 15.6C18 13.7 16.5 12.1 14.3 10.6C14.1 12.1 13.3 12.8 12.4 13.4C11.2 14.2 10.4 15.1 10.4 16.3C10.4 18.1 12 19.5 14 19.5Z"
        className="fill-amber-400"
      />
    </svg>
  );
}

export function LayoutShell({
  activeSection,
  onNavigate,
  unacknowledgedAlertsCount,
  connectionStatus,
  theme,
  onToggleTheme,
  onRefresh,
  children,
}: LayoutShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const handleManualRefresh = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      await Promise.resolve(onRefresh());
    } finally {
      window.setTimeout(() => setSyncing(false), 450);
    }
  };

  const formattedDate = now.toLocaleDateString([], {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const formattedTime = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const connectionMeta: Record<
    ConnectionStatus,
    { label: string; textClass: string; dotClass: string; ringClass: string }
  > = {
    connected: {
      label: 'Live Sync',
      textClass: 'text-teal-700 dark:text-teal-400',
      dotClass: 'bg-teal-600 dark:bg-teal-400',
      ringClass: 'bg-teal-500/35 dark:bg-teal-400/35',
    },
    reconnecting: {
      label: 'Reconnecting',
      textClass: 'text-amber-700 dark:text-amber-400',
      dotClass: 'bg-amber-500',
      ringClass: 'bg-amber-500/35',
    },
    offline: {
      label: 'Offline',
      textClass: 'text-red-700 dark:text-red-400',
      dotClass: 'bg-red-600',
      ringClass: 'bg-red-500/35',
    },
    unavailable: {
      label: 'Unavailable',
      textClass: 'text-red-700 dark:text-red-400',
      dotClass: 'bg-red-600',
      ringClass: 'bg-red-500/35',
    },
  };

  const conn = connectionMeta[connectionStatus];
  const section = SECTION_META[activeSection];

  const handleSelectNav = (id: NavSection) => {
    onNavigate(id);
    setMobileMenuOpen(false);
  };

  const sidebarContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col bg-[#0C1424] dark:bg-[#050A14] text-slate-100 border-r border-slate-800/90 shadow-lg shadow-slate-950/15">
      <div className="flex h-16 items-center justify-between px-4 border-b border-slate-800/80">
        <button
          type="button"
          onClick={() => handleSelectNav('overview')}
          className="flex items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 rounded-lg"
        >
          <AlaavBrandMark />
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <span className="block font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
                Alaav
              </span>
              <span className="block text-[11px] text-slate-400 whitespace-nowrap">
                Night Shelter Operations
              </span>
            </div>
          )}
        </button>

        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/70 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 px-3 py-5 space-y-1.5" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectNav(item.id)}
              title={collapsed && !isMobile ? item.label : undefined}
              className={`relative w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                active
                  ? 'text-teal-200'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/55'
              }`}
            >
              {active && (
                <motion.span
                  layoutId={isMobile ? 'alaav-nav-active-mobile' : 'alaav-nav-active-desktop'}
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-lg bg-teal-500/15 border border-teal-400/25 shadow-xs"
                  aria-hidden="true"
                />
              )}
              <span className="relative z-10 flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors ${
                    active ? 'text-teal-400' : 'text-slate-400'
                  }`}
                />
                {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
              </span>
              {item.id === 'alerts' && unacknowledgedAlertsCount > 0 && (
                <span
                  className={`relative z-10 font-mono tabular-nums text-xs font-semibold ${
                    active ? 'text-red-300' : 'text-red-400'
                  }`}
                >
                  {unacknowledgedAlertsCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {!isMobile && (
        <div className="p-3 border-t border-slate-800/80">
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 transition-colors"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <>
                <ChevronLeft className="w-4 h-4" />
                <span>Collapse sidebar</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="relative min-h-screen flex bg-[#EEF2F6] text-[#0F172A] dark:bg-[#070C17] dark:text-[#F1F5F9]">
      {/* Subtle Ambient Atmospheric Backdrop */}
      <div
        className="fixed inset-0 pointer-events-none overflow-hidden z-0"
        aria-hidden="true"
      >
        <div className="alaav-ops-grid absolute inset-0 opacity-75 dark:opacity-65 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_85%)]" />
        <div className="alaav-ambient-orb-1 absolute -top-28 right-[8%] w-[520px] h-[520px] rounded-full bg-teal-400/12 dark:bg-teal-500/8 blur-[110px]" />
        <div className="alaav-ambient-orb-2 absolute top-[42%] -left-24 w-[460px] h-[460px] rounded-full bg-sky-400/10 dark:bg-sky-500/6 blur-[115px]" />
        <div className="alaav-ambient-orb-3 absolute -bottom-24 right-[22%] w-[420px] h-[420px] rounded-full bg-amber-400/9 dark:bg-amber-500/5 blur-[110px]" />
      </div>

      {/* Desktop Sidebar */}
      <aside
        className={`relative z-20 hidden lg:block shrink-0 transition-[width] duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[248px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="relative z-10 w-64 max-w-[80vw] h-full"
            >
              {sidebarContent(true)}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white/85 dark:bg-[#0B1220]/85 backdrop-blur-md border-b border-slate-200/90 dark:border-[#1F2D47] shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.2)] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white truncate leading-tight">
                {section.title}
              </h1>
              <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {section.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <div
              className="hidden md:flex items-center gap-2 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap"
              title="Current local operations time"
            >
              <span>{formattedDate}</span>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
                ·
              </span>
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                {formattedTime}
              </span>
            </div>

            <span
              className="hidden md:block h-4 w-px bg-slate-200 dark:bg-[#1F2D47]"
              aria-hidden="true"
            />

            <button
              type="button"
              onClick={() => void handleManualRefresh()}
              title="Refresh live operational state"
              className="inline-flex items-center gap-2 text-xs font-medium whitespace-nowrap rounded-lg px-2.5 py-1.5 border border-slate-200/80 dark:border-[#1F2D47] bg-slate-50/80 dark:bg-[#10192B]/80 hover:bg-white dark:hover:bg-[#152036] hover:border-slate-300 dark:hover:border-slate-600 transition-all shadow-2xs"
            >
              {connectionStatus === 'offline' || connectionStatus === 'unavailable' ? (
                <WifiOff className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
              ) : (
                <span className="relative flex h-2 w-2 items-center justify-center shrink-0">
                  {connectionStatus === 'connected' && (
                    <span
                      className={`absolute inline-flex h-3 w-3 rounded-full animate-ping opacity-60 ${conn.ringClass}`}
                    />
                  )}
                  <span className={`relative h-2 w-2 rounded-full ${conn.dotClass}`} />
                </span>
              )}
              <span className={conn.textClass}>{conn.label}</span>
              <RefreshCw
                className={`w-3 h-3 text-slate-400 transition-transform duration-500 ${
                  syncing ? 'animate-spin text-teal-600 dark:text-teal-400' : ''
                }`}
              />
            </button>

            <span
              className="hidden xl:block h-4 w-px bg-slate-200 dark:bg-[#1F2D47]"
              aria-hidden="true"
            />

            <span className="hidden xl:inline-block text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
              Night Ops Coordinator
            </span>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-lg border border-slate-200/90 dark:border-[#1F2D47] bg-white/90 dark:bg-[#10192B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#152036] hover:border-slate-300 dark:hover:border-slate-600 shadow-2xs transition-all"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-700" />
              )}
            </button>
          </div>
        </header>

        {(connectionStatus === 'offline' || connectionStatus === 'unavailable') && (
          <div className="bg-red-50/95 dark:bg-red-950/60 backdrop-blur-sm border-b border-red-200 dark:border-red-900/70 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-4 text-xs text-red-800 dark:text-red-200">
            <div className="flex items-center gap-2">
              <Wifi className="w-4 h-4 shrink-0" />
              <span>
                {connectionStatus === 'offline'
                  ? 'Browser is offline. Displayed shelter counts may be outdated until connectivity resumes.'
                  : 'Operations backend unreachable. Live SMS updates and alert acknowledgements are paused.'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleManualRefresh()}
              className="font-medium underline underline-offset-2 whitespace-nowrap hover:text-red-950 dark:hover:text-white"
            >
              Retry connection
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
