import React from 'react';
import { AlertCircle, CheckCircle2, Clock, Phone } from 'lucide-react';
import type { OverviewMetrics, ShelterView } from '../types/alaav';
import { formatFreshness } from '../lib/format';

interface FreshnessMonitorPanelProps {
  shelters: ShelterView[];
  metrics: OverviewMetrics;
  onInspectShelter: (shelterId: string) => void;
}

export function FreshnessMonitorPanel({
  shelters,
  metrics,
  onInspectShelter,
}: FreshnessMonitorPanelProps) {
  const unverifiedShelters = [...shelters]
    .filter((s) => s.freshness !== 'fresh')
    .sort((a, b) => b.staleMinutes - a.staleMinutes);

  const total = Math.max(1, metrics.totalShelters);
  const freshPct = Math.round((metrics.freshSheltersCount / total) * 100);
  const agingPct = Math.round((metrics.agingSheltersCount / total) * 100);
  const stalePct = Math.max(0, 100 - freshPct - agingPct);

  return (
    <section className="rounded-xl border border-slate-200/90 dark:border-[#1F2D47] bg-white/95 dark:bg-[#0F182A]/95 backdrop-blur-xs shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] dark:shadow-[0_4px_18px_-4px_rgba(0,0,0,0.35)] overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200/90 dark:border-[#1F2D47] flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Data Freshness &amp; Verification
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tracks caretaker SMS confirmation recency · Stale bed counts excluded from verified capacity
          </p>
        </div>

        <div className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
          Verified free: <strong>{metrics.verifiedAvailableBeds}</strong> beds
          {metrics.unverifiedStaleBeds > 0 && (
            <span className="text-red-600 dark:text-red-400">
              {' '}
              · Unverified: {metrics.unverifiedStaleBeds}
            </span>
          )}
        </div>
      </div>

      <div className="p-5 space-y-4">
        {/* Stacked Freshness Proportion Bar */}
        <div className="space-y-3">
          <div className="h-2.5 w-full rounded-full overflow-hidden flex gap-0.5 bg-slate-100 dark:bg-slate-800">
            {metrics.freshSheltersCount > 0 && (
              <div
                className="bg-teal-600 dark:bg-teal-400 h-full rounded-full transition-all duration-500"
                style={{ width: `${freshPct}%` }}
                title={`Fresh: ${metrics.freshSheltersCount} shelters`}
              />
            )}
            {metrics.agingSheltersCount > 0 && (
              <div
                className="bg-amber-500 h-full rounded-full transition-all duration-500"
                style={{ width: `${agingPct}%` }}
                title={`Aging: ${metrics.agingSheltersCount} shelters`}
              />
            )}
            {metrics.staleSheltersCount > 0 && (
              <div
                className="bg-red-600 dark:bg-red-500 h-full rounded-full transition-all duration-500"
                style={{ width: `${stalePct}%` }}
                title={`Stale: ${metrics.staleSheltersCount} shelters`}
              />
            )}
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div className="p-2.5 rounded-lg bg-slate-50/90 dark:bg-[#09101D]/80 border border-slate-200/70 dark:border-[#1F2D47]/80 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-teal-600 dark:text-teal-400" />
              <div className="min-w-0">
                <div className="font-semibold text-slate-900 dark:text-white tabular-nums">
                  {metrics.freshSheltersCount} Fresh
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  &lt; 45m
                </div>
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-slate-50/90 dark:bg-[#09101D]/80 border border-slate-200/70 dark:border-[#1F2D47]/80 flex items-center gap-2">
              <Clock className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="min-w-0">
                <div className="font-semibold text-slate-900 dark:text-white tabular-nums">
                  {metrics.agingSheltersCount} Aging
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  45–89m
                </div>
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-slate-50/90 dark:bg-[#09101D]/80 border border-slate-200/70 dark:border-[#1F2D47]/80 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
              <div className="min-w-0">
                <div className="font-semibold text-slate-900 dark:text-white tabular-nums">
                  {metrics.staleSheltersCount} Stale
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  &ge; 90m
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Shelters Requiring Confirmation */}
        {unverifiedShelters.length === 0 ? (
          <div className="p-3.5 rounded-lg border border-slate-200/80 dark:border-[#1F2D47] bg-slate-50/80 dark:bg-[#09101D] text-xs text-teal-700 dark:text-teal-400">
            All shelters have confirmed availability via SMS within the last 45 minutes.
          </div>
        ) : (
          <div className="divide-y divide-slate-200/80 dark:divide-[#1F2D47] border border-slate-200/90 dark:border-[#1F2D47] rounded-xl overflow-hidden bg-white/70 dark:bg-[#09101D]/70">
            {unverifiedShelters.map((s) => (
              <div
                key={s.id}
                onClick={() => onInspectShelter(s.id)}
                className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs cursor-pointer hover:bg-slate-50 dark:hover:bg-[#152138]/75 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">
                      {s.id}
                    </span>
                    <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {s.name}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <Phone className="w-3 h-3" />
                    <span className="font-mono">{s.caretakerPhone}</span>
                    <span aria-hidden="true">·</span>
                    <span>{s.caretakerName}</span>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div
                    className={`font-semibold ${
                      s.freshness === 'stale'
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {s.freshness === 'stale' ? 'Stale · Unverified' : 'Aging · Follow up'}
                  </div>
                  <div className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                    Last SMS {formatFreshness(s.staleMinutes)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
