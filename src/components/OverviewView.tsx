import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BedDouble,
  Building2,
  Clock,
  CloudSnow,
  Flame,
  MessageSquare,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  UserX,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { ActivityEvent, DashboardPayload } from '../types/alaav';
import type { ThemeMode } from '../hooks/useTheme';
import type { NavSection } from './LayoutShell';
import { AnimatedNumber } from './AnimatedNumber';
import { ShelterActivityMap } from './ShelterActivityMap';
import { CapacityAnalyticsChart } from './CapacityAnalyticsChart';
import { AvailabilityTrendChart } from './AvailabilityTrendChart';
import { TurnAwayAnalyticsCharts } from './TurnAwayAnalyticsCharts';
import { FreshnessMonitorPanel } from './FreshnessMonitorPanel';
import {
  formatDateTime,
  formatFreshness,
  formatTime,
  getFreshnessLabel,
  getFreshnessTextClass,
  getStatusBarClass,
  getStatusLabel,
  getStatusTextClass,
} from '../lib/format';

interface OverviewViewProps {
  dashboard: DashboardPayload;
  theme: ThemeMode;
  onNavigate: (section: NavSection) => void;
  onInspectShelter: (shelterId: string) => void;
}

type OverviewTableFilter = 'all' | 'red' | 'stale';
type ActivityFilter = 'all' | ActivityEvent['type'];

function ActivityEventIcon({ type, severity }: { type: ActivityEvent['type']; severity: ActivityEvent['severity'] }) {
  const toneClass =
    severity === 'critical'
      ? 'bg-red-500/12 text-red-600 dark:text-red-400'
      : severity === 'warning'
        ? 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
        : 'bg-teal-500/12 text-teal-700 dark:text-teal-400';

  const Icon =
    type === 'turnaway'
      ? UserX
      : type === 'alert'
        ? AlertTriangle
        : type === 'weather'
          ? CloudSnow
          : type === 'seeker'
            ? MessageSquare
            : Activity;

  return (
    <span className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${toneClass}`}>
      <Icon className="w-3.5 h-3.5" />
    </span>
  );
}

export function OverviewView({
  dashboard,
  theme,
  onNavigate,
  onInspectShelter,
}: OverviewViewProps) {
  const [tableFilter, setTableFilter] = useState<OverviewTableFilter>('all');
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all');

  const {
    metrics,
    shelters,
    snapshots,
    turnAwayAnalytics,
    recentActivity,
    alerts,
    weatherState,
    lastSmsAt,
    storageMode,
  } = dashboard;

  const openAlerts = alerts.filter((a) => !a.acknowledged && !a.resolved);

  const visibleShelters = useMemo(() => {
    const base =
      tableFilter === 'red'
        ? shelters.filter((s) => s.status === 'red')
        : tableFilter === 'stale'
          ? shelters.filter((s) => s.isStale)
          : shelters;

    return [...base].sort((a, b) => {
      if (a.status === 'red' && b.status !== 'red') return -1;
      if (b.status === 'red' && a.status !== 'red') return 1;
      return b.occupancyPercent - a.occupancyPercent;
    });
  }, [shelters, tableFilter]);

  const visibleActivity = useMemo(() => {
    const list =
      activityFilter === 'all'
        ? recentActivity
        : recentActivity.filter((item) => item.type === activityFilter);
    return list.slice(0, 12);
  }, [recentActivity, activityFilter]);

  // Real snapshot-to-snapshot bed delta computed from actual backend history
  const bedDelta = useMemo(() => {
    if (snapshots.length < 2) return null;
    const latest = snapshots[snapshots.length - 1];
    const previous = snapshots[snapshots.length - 2];
    return latest.totalAvailableBeds - previous.totalAvailableBeds;
  }, [snapshots]);

  const totalSheltersSafe = Math.max(1, metrics.totalShelters);
  const freshPct = (metrics.freshSheltersCount / totalSheltersSafe) * 100;
  const agingPct = (metrics.agingSheltersCount / totalSheltersSafe) * 100;
  const stalePct = Math.max(0, 100 - freshPct - agingPct);

  const totalBedsSafe = Math.max(1, metrics.totalBeds);
  const verifiedBedsPct = Math.min(100, (metrics.verifiedAvailableBeds / totalBedsSafe) * 100);
  const unverifiedBedsPct = Math.min(
    100 - verifiedBedsPct,
    (metrics.unverifiedStaleBeds / totalBedsSafe) * 100
  );

  const topImpactedShelter = turnAwayAnalytics.byShelter[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Operational Context Bar */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-1 text-xs text-slate-600 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
            <CloudSnow
              className={`w-3.5 h-3.5 ${
                weatherState.coldWaveWarningActive
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-slate-400'
              }`}
            />
            <span>{weatherState.advisoryLabel}</span>
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
            ·
          </span>
          <span className="font-mono tabular-nums">
            Forecast min {weatherState.forecastMinTempC}°C
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
            ·
          </span>
          <span className="font-mono tabular-nums">
            Critical threshold &ge;{weatherState.criticalThresholdPercent}%
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums text-[11px]">
          <span>
            Last SMS:{' '}
            <strong className="font-medium text-slate-800 dark:text-slate-200">
              {lastSmsAt ? formatDateTime(lastSmsAt) : 'Awaiting gateway'}
            </strong>
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
            ·
          </span>
          <span>Store: {storageMode === 'dynamodb' ? 'DynamoDB' : 'Local Persistent'}</span>
        </div>
      </div>

      {/* Active Critical Alert Banner */}
      {openAlerts.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="rounded-xl border border-red-300/90 dark:border-red-900/70 bg-gradient-to-r from-red-50/95 via-red-50/80 to-white/90 dark:from-red-950/45 dark:via-red-950/30 dark:to-[#10192B]/90 backdrop-blur-xs px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xs"
        >
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-600/12 dark:bg-red-500/15 text-red-600 dark:text-red-400">
              <AlertTriangle className="w-4 h-4" />
            </span>
            <div className="text-xs sm:text-sm text-red-950 dark:text-red-100">
              <span className="font-semibold tabular-nums">
                {openAlerts.length} unacknowledged cold-wave{' '}
                {openAlerts.length === 1 ? 'alert' : 'alerts'}
              </span>
              <span className="text-red-800 dark:text-red-200">
                {' '}
                · Affecting{' '}
                <span className="font-mono font-semibold">
                  {openAlerts.map((a) => a.shelterId).join(', ')}
                </span>
                {weatherState.isSimulated ? ' (Simulated cold-wave advisory active)' : ''}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('alerts')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white shadow-xs transition-all whitespace-nowrap shrink-0"
          >
            <span>Respond to alerts</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </motion.div>
      )}

      {/* A. Four Distinct Operational Metric Surfaces */}
      <section
        aria-label="Key operational metrics"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        {/* 1. Total Shelters — Network Coverage & Freshness Bar */}
        <div className="group rounded-xl border border-slate-200/90 dark:border-[#1F2D47] bg-white/95 dark:bg-[#0F182A]/95 backdrop-blur-xs p-5 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] dark:shadow-[0_4px_18px_-4px_rgba(0,0,0,0.35)] hover:border-slate-300 dark:hover:border-slate-600 hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Total Shelters
              </div>
              <div className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                <AnimatedNumber value={metrics.totalShelters} />
              </div>
            </div>
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700/60">
              <Building2 className="w-4 h-4" />
            </span>
          </div>

          <div className="mt-4 space-y-2">
            <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-800/90 gap-0.5">
              {metrics.freshSheltersCount > 0 && (
                <div
                  className="h-full bg-teal-600 dark:bg-teal-400 rounded-full transition-all duration-500"
                  style={{ width: `${freshPct}%` }}
                />
              )}
              {metrics.agingSheltersCount > 0 && (
                <div
                  className="h-full bg-amber-500 dark:bg-amber-400 rounded-full transition-all duration-500"
                  style={{ width: `${agingPct}%` }}
                />
              )}
              {metrics.staleSheltersCount > 0 && (
                <div
                  className="h-full bg-red-600 dark:bg-red-500 rounded-full transition-all duration-500"
                  style={{ width: `${stalePct}%` }}
                />
              )}
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
              <span>
                {metrics.freshSheltersCount} fresh · {metrics.agingSheltersCount} aging
                {metrics.staleSheltersCount > 0 && (
                  <span className="text-red-600 dark:text-red-400 font-semibold">
                    {' '}
                    · {metrics.staleSheltersCount} stale
                  </span>
                )}
              </span>
              <span className="font-mono text-slate-500 dark:text-slate-400">
                {metrics.totalBeds} beds
              </span>
            </div>
          </div>
        </div>

        {/* 2. Verified Available Beds — Highlighted Operational Focus */}
        <div className="group rounded-xl border border-teal-200/85 dark:border-teal-800/45 bg-gradient-to-br from-white via-white to-teal-50/70 dark:from-[#0F182A] dark:via-[#0F182A] dark:to-teal-950/30 backdrop-blur-xs p-5 shadow-[0_2px_12px_-3px_rgba(13,148,136,0.10)] dark:shadow-[0_4px_20px_-4px_rgba(0,0,0,0.4)] hover:border-teal-300 dark:hover:border-teal-700/70 hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-teal-800 dark:text-teal-300">
                Verified Available Beds
              </div>
              <div className="mt-2 flex items-baseline gap-2.5">
                <span className="font-display text-3xl font-bold tracking-tight text-teal-700 dark:text-teal-400">
                  <AnimatedNumber value={metrics.verifiedAvailableBeds} />
                </span>
                {bedDelta !== null && bedDelta !== 0 && (
                  <span
                    className={`inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                      bedDelta > 0
                        ? 'text-teal-700 dark:text-teal-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                    title="Change vs. prior recorded snapshot"
                  >
                    {bedDelta > 0 ? (
                      <TrendingUp className="w-3 h-3" />
                    ) : (
                      <TrendingDown className="w-3 h-3" />
                    )}
                    {bedDelta > 0 ? `+${bedDelta}` : bedDelta}
                  </span>
                )}
              </div>
            </div>
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-500/12 dark:bg-teal-400/15 text-teal-700 dark:text-teal-300 border border-teal-500/20">
              <BedDouble className="w-4 h-4" />
            </span>
          </div>

          <div className="mt-4 space-y-2">
            <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-slate-200/80 dark:bg-slate-800/90">
              <div
                className="h-full bg-teal-600 dark:bg-teal-400 transition-all duration-500"
                style={{ width: `${verifiedBedsPct}%` }}
              />
              {metrics.unverifiedStaleBeds > 0 && (
                <div
                  className="h-full bg-amber-400/75 dark:bg-amber-500/60 transition-all duration-500"
                  style={{ width: `${unverifiedBedsPct}%` }}
                />
              )}
            </div>

            <div className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
              of <span className="font-mono font-medium">{metrics.totalBeds}</span> total ·{' '}
              {metrics.unverifiedStaleBeds > 0 ? (
                <span className="text-amber-700 dark:text-amber-400 font-medium">
                  {metrics.unverifiedStaleBeds} unverified (stale)
                </span>
              ) : (
                <span className="text-teal-700 dark:text-teal-400 font-medium">all verified</span>
              )}
            </div>
          </div>
        </div>

        {/* 3. Critical Capacity — Threshold & Utilization Monitor */}
        <div
          className={`group rounded-xl border backdrop-blur-xs p-5 transition-all duration-200 hover:-translate-y-0.5 flex flex-col justify-between ${
            metrics.criticalSheltersCount > 0
              ? 'border-red-200/90 dark:border-red-900/55 bg-gradient-to-br from-white via-white to-red-50/70 dark:from-[#0F182A] dark:via-[#0F182A] dark:to-red-950/30 shadow-[0_2px_12px_-3px_rgba(220,38,38,0.10)] dark:shadow-[0_4px_20px_-4px_rgba(0,0,0,0.4)] hover:border-red-300 dark:hover:border-red-800/70'
              : 'border-slate-200/90 dark:border-[#1F2D47] bg-white/95 dark:bg-[#0F182A]/95 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] dark:shadow-[0_4px_18px_-4px_rgba(0,0,0,0.35)] hover:border-slate-300 dark:hover:border-slate-600'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Critical Capacity
              </div>
              <div
                className={`mt-2 font-display text-3xl font-bold tracking-tight ${
                  metrics.criticalSheltersCount > 0
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                <AnimatedNumber value={metrics.criticalSheltersCount} />
              </div>
            </div>
            <span
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                metrics.criticalSheltersCount > 0
                  ? 'bg-red-500/12 text-red-600 dark:text-red-400 border-red-500/20'
                  : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200/70 dark:border-slate-700/60'
              }`}
            >
              <ShieldAlert className="w-4 h-4" />
            </span>
          </div>

          <div className="mt-4 space-y-2">
            <div className="relative h-1.5 w-full rounded-full bg-slate-200/85 dark:bg-slate-800/90 overflow-visible">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  metrics.overallOccupancyPercent >= 90
                    ? 'bg-red-600 dark:bg-red-500'
                    : metrics.overallOccupancyPercent >= 70
                      ? 'bg-amber-500 dark:bg-amber-400'
                      : 'bg-teal-600 dark:bg-teal-400'
                }`}
                style={{ width: `${Math.min(100, metrics.overallOccupancyPercent)}%` }}
              />
              {/* 90% Critical threshold tick */}
              <span
                className="absolute top-1/2 -translate-y-1/2 w-0.5 h-3 bg-red-500/80 dark:bg-red-400/90 rounded-full"
                style={{ left: '90%' }}
                title="90% critical threshold"
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
              <span>
                <strong className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                  {metrics.overallOccupancyPercent}%
                </strong>{' '}
                network utilization
              </span>
              <span>{metrics.warningSheltersCount} high</span>
            </div>
          </div>
        </div>

        {/* 4. Turned Away Tonight — Unmet Demand Breakdown */}
        <div
          className={`group rounded-xl border backdrop-blur-xs p-5 transition-all duration-200 hover:-translate-y-0.5 flex flex-col justify-between ${
            metrics.peopleTurnedAwayTonight > 0
              ? 'border-amber-200/90 dark:border-amber-900/50 bg-gradient-to-br from-white via-white to-amber-50/75 dark:from-[#0F182A] dark:via-[#0F182A] dark:to-amber-950/25 shadow-[0_2px_12px_-3px_rgba(217,119,6,0.10)] dark:shadow-[0_4px_20px_-4px_rgba(0,0,0,0.4)] hover:border-amber-300 dark:hover:border-amber-800/70'
              : 'border-slate-200/90 dark:border-[#1F2D47] bg-white/95 dark:bg-[#0F182A]/95 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] dark:shadow-[0_4px_18px_-4px_rgba(0,0,0,0.35)] hover:border-slate-300 dark:hover:border-slate-600'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Turned Away Tonight
              </div>
              <div
                className={`mt-2 font-display text-3xl font-bold tracking-tight ${
                  metrics.peopleTurnedAwayTonight > 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                <AnimatedNumber value={metrics.peopleTurnedAwayTonight} />
              </div>
            </div>
            <span
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                metrics.peopleTurnedAwayTonight > 0
                  ? 'bg-amber-500/12 text-amber-700 dark:text-amber-400 border-amber-500/20'
                  : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200/70 dark:border-slate-700/60'
              }`}
            >
              <Flame className="w-4 h-4" />
            </span>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-200/75 dark:border-[#1F2D47]/80 flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
            <span>
              across{' '}
              <strong className="font-mono text-slate-800 dark:text-slate-200">
                {metrics.turnAwayEventsTonight}
              </strong>{' '}
              {metrics.turnAwayEventsTonight === 1 ? 'report' : 'reports'}
            </span>
            {topImpactedShelter ? (
              <button
                type="button"
                onClick={() => onInspectShelter(topImpactedShelter.shelterId)}
                className="font-mono font-semibold text-amber-700 dark:text-amber-400 hover:underline whitespace-nowrap"
                title={`Inspect ${topImpactedShelter.shelterName}`}
              >
                Peak: {topImpactedShelter.shelterId} ({topImpactedShelter.totalPeople})
              </button>
            ) : (
              <span className="text-teal-700 dark:text-teal-400 font-medium">No overflow</span>
            )}
          </div>
        </div>
      </section>

      {/* Dominant Geospatial Anchor: Large Interactive Leaflet Map */}
      <ShelterActivityMap
        shelters={shelters}
        theme={theme}
        onInspectShelter={onInspectShelter}
      />

      {/* B + C: Capacity Utilization & Historical Availability Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6">
          <CapacityAnalyticsChart
            shelters={shelters}
            metrics={metrics}
            theme={theme}
            onInspectShelter={onInspectShelter}
          />
        </div>
        <div className="lg:col-span-6">
          <AvailabilityTrendChart snapshots={snapshots} theme={theme} />
        </div>
      </div>

      {/* D + G: Unmet-Demand Charts & Data Freshness Monitoring */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7">
          <TurnAwayAnalyticsCharts
            byShelter={turnAwayAnalytics.byShelter}
            timeline={turnAwayAnalytics.timeline}
            theme={theme}
            onSelectShelter={onInspectShelter}
          />
        </div>
        <div className="xl:col-span-5">
          <FreshnessMonitorPanel
            shelters={shelters}
            metrics={metrics}
            onInspectShelter={onInspectShelter}
          />
        </div>
      </div>

      {/* Operational Capacity Table + Live Event Timeline */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Capacity Table */}
        <section className="xl:col-span-7 rounded-xl border border-slate-200/90 dark:border-[#1F2D47] bg-white/95 dark:bg-[#0F182A]/95 backdrop-blur-xs shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] dark:shadow-[0_4px_18px_-4px_rgba(0,0,0,0.35)] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200/90 dark:border-[#1F2D47] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Shelter Capacity Overview
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Sorted by urgency · Click any shelter to inspect update logs
              </p>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100/90 dark:bg-[#09101D] border border-slate-200/80 dark:border-[#1F2D47]">
                {(
                  [
                    { id: 'all', label: `All (${shelters.length})` },
                    { id: 'red', label: `Critical (${metrics.criticalSheltersCount})` },
                    { id: 'stale', label: `Stale (${metrics.staleSheltersCount})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTableFilter(tab.id)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-all whitespace-nowrap tabular-nums ${
                      tableFilter === tab.id
                        ? 'bg-white dark:bg-[#162238] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => onNavigate('shelters')}
                className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
              >
                Full table
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/90 dark:border-[#1F2D47] text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-[#09101D]/60">
                  <th className="py-2.5 px-5">Shelter</th>
                  <th className="py-2.5 px-3 text-right">Beds Free</th>
                  <th className="py-2.5 px-3 w-36">Occupancy</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-5 text-right">Freshness</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-[#1F2D47] text-xs">
                {visibleShelters.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-10 px-5 text-center text-slate-500 dark:text-slate-400"
                    >
                      No shelters match this filter.
                    </td>
                  </tr>
                ) : (
                  visibleShelters.map((shelter) => (
                    <tr
                      key={shelter.id}
                      onClick={() => onInspectShelter(shelter.id)}
                      className="cursor-pointer hover:bg-slate-50/90 dark:hover:bg-[#152138]/80 transition-colors"
                    >
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                            {shelter.id}
                          </span>
                          <span className="font-medium text-slate-900 dark:text-white truncate max-w-[200px]">
                            {shelter.name}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[240px]">
                          {shelter.location}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            shelter.isStale
                              ? 'text-slate-400 dark:text-slate-500'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {shelter.freeBeds}
                        </span>
                        <span className="text-slate-400 dark:text-slate-500">
                          /{shelter.totalBeds}
                        </span>
                      </td>

                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden min-w-[56px]">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${getStatusBarClass(
                                shelter.status
                              )} ${shelter.isStale ? 'opacity-55' : ''}`}
                              style={{ width: `${Math.min(100, shelter.occupancyPercent)}%` }}
                            />
                          </div>
                          <span className="font-mono tabular-nums w-9 text-right text-slate-700 dark:text-slate-200">
                            {shelter.occupancyPercent}%
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`font-semibold ${getStatusTextClass(shelter.status)}`}>
                          {getStatusLabel(shelter.status)}
                        </span>
                      </td>

                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className={`font-medium ${getFreshnessTextClass(shelter.freshness)}`}>
                          {getFreshnessLabel(shelter.freshness)}
                        </div>
                        <div className="inline-flex items-center justify-end gap-1 font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                          {shelter.isStale && <Clock className="w-3 h-3 text-red-500" />}
                          {formatFreshness(shelter.staleMinutes)}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* E. Live Event Timeline */}
        <section className="xl:col-span-5 rounded-xl border border-slate-200/90 dark:border-[#1F2D47] bg-white/95 dark:bg-[#0F182A]/95 backdrop-blur-xs shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] dark:shadow-[0_4px_18px_-4px_rgba(0,0,0,0.35)] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200/90 dark:border-[#1F2D47] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Live Activity Timeline
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  SMS gateway events, seeker queries, and coordinator responses
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('turnaways')}
                className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
              >
                Turn-aways
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-0.5 rounded-lg bg-slate-100/90 dark:bg-[#09101D] border border-slate-200/80 dark:border-[#1F2D47]">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'availability', label: 'FREE' },
                  { id: 'turnaway', label: 'TURNED' },
                  { id: 'seeker', label: 'SHELTER' },
                  { id: 'alert', label: 'Alerts' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActivityFilter(tab.id)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-all whitespace-nowrap ${
                    activityFilter === tab.id
                      ? 'bg-white dark:bg-[#162238] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {visibleActivity.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
              No backend events match this filter yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80 dark:divide-[#1F2D47] max-h-[560px] overflow-y-auto">
              {visibleActivity.map((item) => (
                <div
                  key={item.id}
                  className="px-5 py-3.5 flex items-start justify-between gap-3 text-xs hover:bg-slate-50/80 dark:hover:bg-[#152138]/60 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <ActivityEventIcon type={item.type} severity={item.severity} />
                    <div className="min-w-0">
                      <p className="text-slate-800 dark:text-slate-100 leading-snug">
                        {item.message}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-medium">{item.source}</span>
                        {item.shelterId && (
                          <>
                            <span aria-hidden="true">·</span>
                            <button
                              type="button"
                              onClick={() => onInspectShelter(item.shelterId!)}
                              className="font-mono font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                            >
                              {item.shelterId}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                    {formatTime(item.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
