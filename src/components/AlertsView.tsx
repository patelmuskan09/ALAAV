import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCheck,
  CheckCircle2,
  CloudSnow,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react';
import type { ColdWaveAlert, WeatherState } from '../types/alaav';
import { AnimatedNumber } from './AnimatedNumber';
import { formatDateTime } from '../lib/format';

interface AlertsViewProps {
  alerts: ColdWaveAlert[];
  weatherState: WeatherState;
  onAcknowledgeAlert: (alertId: string) => Promise<void>;
  onResolveAlert: (alertId: string, reason?: string) => Promise<void>;
  onToggleWeatherSimulation: (active: boolean) => Promise<void>;
  onInspectShelter: (shelterId: string) => void;
}

type AlertTab = 'active' | 'acknowledged' | 'resolved' | 'all';

export function AlertsView({
  alerts,
  weatherState,
  onAcknowledgeAlert,
  onResolveAlert,
  onToggleWeatherSimulation,
  onInspectShelter,
}: AlertsViewProps) {
  const [tab, setTab] = useState<AlertTab>('all');
  const [pendingAlertIds, setPendingAlertIds] = useState<Record<string, boolean>>({});
  const [simPending, setSimPending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const counts = useMemo(
    () => ({
      all: alerts.length,
      active: alerts.filter((a) => !a.acknowledged && !a.resolved).length,
      acknowledged: alerts.filter((a) => a.acknowledged && !a.resolved).length,
      resolved: alerts.filter((a) => a.resolved).length,
    }),
    [alerts]
  );

  const visibleAlerts = useMemo(() => {
    if (tab === 'active') return alerts.filter((a) => !a.acknowledged && !a.resolved);
    if (tab === 'acknowledged') return alerts.filter((a) => a.acknowledged && !a.resolved);
    if (tab === 'resolved') return alerts.filter((a) => a.resolved);
    return alerts;
  }, [alerts, tab]);

  const handleAcknowledge = async (alertId: string) => {
    if (pendingAlertIds[alertId]) return;
    setActionError(null);
    setPendingAlertIds((prev) => ({ ...prev, [alertId]: true }));

    try {
      await onAcknowledgeAlert(alertId);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Could not persist alert acknowledgement'
      );
    } finally {
      setPendingAlertIds((prev) => {
        const next = { ...prev };
        delete next[alertId];
        return next;
      });
    }
  };

  const handleResolve = async (alertId: string) => {
    if (pendingAlertIds[alertId]) return;
    setActionError(null);
    setPendingAlertIds((prev) => ({ ...prev, [alertId]: true }));

    try {
      await onResolveAlert(alertId, 'Overflow coordinated and resolved by operations team.');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Could not resolve alert'
      );
    } finally {
      setPendingAlertIds((prev) => {
        const next = { ...prev };
        delete next[alertId];
        return next;
      });
    }
  };

  const handleToggleWeather = async () => {
    if (simPending) return;
    setActionError(null);
    setSimPending(true);
    try {
      await onToggleWeatherSimulation(!weatherState.coldWaveWarningActive);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to update weather simulation control'
      );
    } finally {
      setSimPending(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Summary Strip */}
      <section
        aria-label="Alert lifecycle summary"
        className="grid grid-cols-1 sm:grid-cols-3 gap-4"
      >
        <div
          className={`rounded-xl border backdrop-blur-xs p-5 flex items-start justify-between gap-3 ${
            counts.active > 0
              ? 'border-red-200/90 dark:border-red-900/60 bg-gradient-to-br from-white via-white to-red-50/70 dark:from-[#0F182A] dark:via-[#0F182A] dark:to-red-950/30 shadow-[0_2px_12px_-3px_rgba(220,38,38,0.10)]'
              : 'border-slate-200/90 dark:border-[#1F2D47] bg-white/95 dark:bg-[#0F182A]/95 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)]'
          }`}
        >
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Active Unacknowledged
            </div>
            <div
              className={`mt-2 font-display text-3xl font-bold tabular-nums ${
                counts.active > 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-slate-900 dark:text-white'
              }`}
            >
              <AnimatedNumber value={counts.active} />
            </div>
          </div>
          <span
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
              counts.active > 0
                ? 'bg-red-500/12 text-red-600 dark:text-red-400 border-red-500/20'
                : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200/70 dark:border-slate-700/60'
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
          </span>
        </div>

        <div className="rounded-xl border border-amber-200/80 dark:border-amber-900/45 bg-gradient-to-br from-white via-white to-amber-50/60 dark:from-[#0F182A] dark:via-[#0F182A] dark:to-amber-950/20 backdrop-blur-xs p-5 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] dark:shadow-[0_4px_18px_-4px_rgba(0,0,0,0.35)] flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Acknowledged (Monitoring)
            </div>
            <div className="mt-2 font-display text-3xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
              <AnimatedNumber value={counts.acknowledged} />
            </div>
          </div>
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/12 text-amber-700 dark:text-amber-400 border border-amber-500/20">
            <CheckCircle2 className="w-4 h-4" />
          </span>
        </div>

        <div className="rounded-xl border border-teal-200/80 dark:border-teal-800/45 bg-gradient-to-br from-white via-white to-teal-50/60 dark:from-[#0F182A] dark:via-[#0F182A] dark:to-teal-950/20 backdrop-blur-xs p-5 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] dark:shadow-[0_4px_18px_-4px_rgba(0,0,0,0.35)] flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Resolved
            </div>
            <div className="mt-2 font-display text-3xl font-bold tabular-nums text-teal-700 dark:text-teal-400">
              <AnimatedNumber value={counts.resolved} />
            </div>
          </div>
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-500/12 text-teal-700 dark:text-teal-400 border border-teal-500/20">
            <CheckCheck className="w-4 h-4" />
          </span>
        </div>
      </section>

      {/* Cold-Wave Condition & Discreet Demo Control Bar */}
      <section className="rounded-xl border border-slate-200/90 dark:border-[#1F2D47] bg-white/95 dark:bg-[#0F182A]/95 backdrop-blur-xs p-5 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] dark:shadow-[0_4px_18px_-4px_rgba(0,0,0,0.35)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <span
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
              weatherState.coldWaveWarningActive
                ? 'bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/25'
                : 'bg-slate-100 dark:bg-slate-800/80 text-slate-500 border-slate-200/80 dark:border-slate-700/60'
            }`}
          >
            <CloudSnow className="w-4 h-4" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <span>{weatherState.advisoryLabel}</span>
              <span className="font-mono text-xs font-medium text-slate-600 dark:text-slate-300">
                · Min {weatherState.forecastMinTempC}°C
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Escalation threshold:{' '}
              <span className="font-mono tabular-nums">
                &ge;{weatherState.criticalThresholdPercent}%
              </span>{' '}
              occupancy · Automatically resolves when SMS availability drops below{' '}
              {weatherState.criticalThresholdPercent}%.{' '}
              <span className="text-amber-700 dark:text-amber-400 font-medium">
                Prototype simulated weather feed.
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0 border-t md:border-t-0 pt-3 md:pt-0 border-slate-200/80 dark:border-[#1F2D47]">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
            Demo weather control:
          </span>
          <button
            type="button"
            disabled={simPending}
            onClick={handleToggleWeather}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-all whitespace-nowrap disabled:opacity-50 ${
              weatherState.coldWaveWarningActive
                ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                : 'border-slate-200 dark:border-[#1F2D47] bg-slate-50 dark:bg-[#09101D] text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-[#162238]'
            }`}
          >
            {simPending
              ? 'Updating...'
              : weatherState.coldWaveWarningActive
                ? 'Disable Simulated Cold-Wave'
                : 'Enable Simulated Cold-Wave'}
          </button>
        </div>
      </section>

      {actionError && (
        <div className="p-3.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/95 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
          {actionError}
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center justify-between gap-4">
        <div
          className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-white/85 dark:bg-[#09101D] border border-slate-200/90 dark:border-[#1F2D47] shadow-2xs"
          role="group"
          aria-label="Filter alerts by lifecycle status"
        >
          {(
            [
              { id: 'all', label: `All (${counts.all})` },
              { id: 'active', label: `Active (${counts.active})` },
              { id: 'acknowledged', label: `Acknowledged (${counts.acknowledged})` },
              { id: 'resolved', label: `Resolved (${counts.resolved})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all whitespace-nowrap tabular-nums ${
                tab === item.id
                  ? 'bg-slate-900 dark:bg-[#162238] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Alert List */}
      {visibleAlerts.length === 0 ? (
        <div className="rounded-xl border border-slate-200/90 dark:border-[#1F2D47] bg-white/95 dark:bg-[#0F182A]/95 p-10 text-center">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            No alerts in this view
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {tab === 'active'
              ? 'All active cold-wave escalations have been acknowledged.'
              : 'Alerts appear when a cold-wave warning coincides with critical shelter occupancy.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {visibleAlerts.map((alert) => {
            const isCriticalOpen = !alert.acknowledged && !alert.resolved && alert.severity === 'critical';
            const isPending = Boolean(pendingAlertIds[alert.id]);

            return (
              <article
                key={alert.id}
                className={`rounded-xl border p-5 transition-all backdrop-blur-xs ${
                  isCriticalOpen
                    ? 'border-red-300/90 dark:border-red-900/75 bg-gradient-to-r from-red-50/75 via-white/95 to-white/95 dark:from-red-950/30 dark:via-[#0F182A]/95 dark:to-[#0F182A]/95 shadow-[0_2px_12px_-3px_rgba(220,38,38,0.10)]'
                    : 'border-slate-200/90 dark:border-[#1F2D47] bg-white/95 dark:bg-[#0F182A]/95 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] dark:shadow-[0_4px_18px_-4px_rgba(0,0,0,0.35)]'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {alert.resolved ? (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-teal-700 dark:text-teal-400">
                          <CheckCheck className="w-4 h-4 shrink-0" />
                          Resolved
                        </span>
                      ) : alert.acknowledged ? (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-400">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          Acknowledged
                        </span>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-1.5 font-semibold ${
                            alert.severity === 'critical'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          {alert.severity === 'critical' ? 'Critical Alert' : 'Warning Alert'}
                        </span>
                      )}
                      <span aria-hidden="true" className="text-slate-400">
                        ·
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {alert.id}
                      </span>
                      <span aria-hidden="true" className="text-slate-400">
                        ·
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        Created {formatDateTime(alert.createdAt)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <button
                        type="button"
                        onClick={() => onInspectShelter(alert.shelterId)}
                        className="inline-flex items-center gap-1.5 text-left font-display text-base font-bold text-slate-900 dark:text-white hover:text-teal-700 dark:hover:text-teal-400 transition-colors"
                      >
                        <span className="font-mono">{alert.shelterId}</span>
                        <span>{alert.shelterName}</span>
                        <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                      </button>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {alert.zone}
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                      {alert.reason}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {alert.occupancyPercent}% occupied ({alert.freeBeds}/{alert.totalBeds} free)
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{alert.weatherCondition}</span>
                    </div>

                    {alert.acknowledged && (
                      <div className="pt-1 text-xs text-slate-600 dark:text-slate-400">
                        Acknowledged by <strong>{alert.acknowledgedBy}</strong> ·{' '}
                        <span className="font-mono tabular-nums">
                          {formatDateTime(alert.acknowledgedAt)}
                        </span>
                      </div>
                    )}

                    {alert.resolved && (
                      <div className="text-xs text-teal-700 dark:text-teal-400">
                        Resolved{' '}
                        <span className="font-mono tabular-nums">
                          {formatDateTime(alert.resolvedAt)}
                        </span>
                        {alert.resolvedReason ? ` · ${alert.resolvedReason}` : ''}
                      </div>
                    )}
                  </div>

                  <div className="shrink-0 flex flex-wrap items-center gap-2">
                    {!alert.acknowledged && !alert.resolved && (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleAcknowledge(alert.id)}
                        className="px-4 py-2 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-700 active:scale-[0.99] text-white shadow-xs disabled:opacity-50 transition-all whitespace-nowrap"
                      >
                        {isPending ? 'Saving...' : 'Acknowledge'}
                      </button>
                    )}

                    {!alert.resolved && (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleResolve(alert.id)}
                        className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#1F2D47] bg-slate-50 dark:bg-[#09101D] text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-[#162238] disabled:opacity-50 transition-colors whitespace-nowrap"
                      >
                        Mark resolved
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
