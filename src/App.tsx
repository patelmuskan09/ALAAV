import { useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { LayoutShell, type NavSection } from './components/LayoutShell';
import { OverviewView } from './components/OverviewView';
import { SheltersView } from './components/SheltersView';
import { TurnAwaysView } from './components/TurnAwaysView';
import { AlertsView } from './components/AlertsView';
import { ShelterDetailDrawer } from './components/ShelterDetailDrawer';
import { useTheme } from './hooks/useTheme';
import { useLiveOperations } from './hooks/useLiveOperations';

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [inspectedShelterId, setInspectedShelterId] = useState<string | null>(null);
  const { theme, toggleTheme } = useTheme();
  const {
    dashboard,
    loading,
    error,
    connectionStatus,
    refresh,
    acknowledgeAlert,
    resolveAlert,
    toggleWeatherSimulation,
    fetchShelterDetail,
    fetchTurnAways,
  } = useLiveOperations();

  return (
    <MotionConfig reducedMotion="user">
      <LayoutShell
        activeSection={activeSection}
        onNavigate={setActiveSection}
        unacknowledgedAlertsCount={dashboard?.metrics.unacknowledgedAlertsCount ?? 0}
        connectionStatus={connectionStatus}
        theme={theme}
        onToggleTheme={toggleTheme}
        onRefresh={refresh}
      >
        {loading && !dashboard ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="h-32 rounded-xl bg-white/80 dark:bg-[#10192B]/80 border border-slate-200/80 dark:border-[#1F2D47] animate-pulse" />
              <div className="h-32 rounded-xl bg-white/80 dark:bg-[#10192B]/80 border border-slate-200/80 dark:border-[#1F2D47] animate-pulse" />
              <div className="h-32 rounded-xl bg-white/80 dark:bg-[#10192B]/80 border border-slate-200/80 dark:border-[#1F2D47] animate-pulse" />
              <div className="h-32 rounded-xl bg-white/80 dark:bg-[#10192B]/80 border border-slate-200/80 dark:border-[#1F2D47] animate-pulse" />
            </div>
            <div className="h-[460px] rounded-xl bg-white/80 dark:bg-[#10192B]/80 border border-slate-200/80 dark:border-[#1F2D47] animate-pulse" />
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="h-72 rounded-xl bg-white/80 dark:bg-[#10192B]/80 border border-slate-200/80 dark:border-[#1F2D47] animate-pulse" />
              <div className="h-72 rounded-xl bg-white/80 dark:bg-[#10192B]/80 border border-slate-200/80 dark:border-[#1F2D47] animate-pulse" />
            </div>
          </div>
        ) : error && !dashboard ? (
          <div className="rounded-xl border border-red-200 dark:border-red-900/70 bg-white/95 dark:bg-[#10192B]/95 backdrop-blur-sm p-10 text-center shadow-sm">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Operations data unavailable
            </h2>
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">{error}</p>
            <button
              type="button"
              onClick={() => void refresh()}
              className="mt-5 px-4 py-2 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white shadow-xs transition-colors"
            >
              Retry connection
            </button>
          </div>
        ) : dashboard ? (
          <AnimatePresence mode="wait">
            <motion.div
              key={activeSection}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
            >
              {activeSection === 'overview' && (
                <OverviewView
                  dashboard={dashboard}
                  theme={theme}
                  onNavigate={setActiveSection}
                  onInspectShelter={setInspectedShelterId}
                />
              )}

              {activeSection === 'shelters' && (
                <SheltersView
                  shelters={dashboard.shelters}
                  onInspectShelter={setInspectedShelterId}
                />
              )}

              {activeSection === 'turnaways' && (
                <TurnAwaysView
                  shelters={dashboard.shelters}
                  theme={theme}
                  liveRefreshKey={dashboard.serverTime}
                  fetchTurnAways={fetchTurnAways}
                  onInspectShelter={setInspectedShelterId}
                />
              )}

              {activeSection === 'alerts' && (
                <AlertsView
                  alerts={dashboard.alerts}
                  weatherState={dashboard.weatherState}
                  onAcknowledgeAlert={acknowledgeAlert}
                  onResolveAlert={resolveAlert}
                  onToggleWeatherSimulation={toggleWeatherSimulation}
                  onInspectShelter={setInspectedShelterId}
                />
              )}
            </motion.div>
          </AnimatePresence>
        ) : null}

        <ShelterDetailDrawer
          shelterId={inspectedShelterId}
          onClose={() => setInspectedShelterId(null)}
          fetchShelterDetail={fetchShelterDetail}
          onAcknowledgeAlert={acknowledgeAlert}
        />
      </LayoutShell>
    </MotionConfig>
  );
}
