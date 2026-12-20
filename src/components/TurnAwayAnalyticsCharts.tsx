import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Repeat } from 'lucide-react';
import type { ShelterTurnAwaySummary, TurnAwayTimeBucket } from '../types/alaav';
import type { ThemeMode } from '../hooks/useTheme';

interface TurnAwayAnalyticsChartsProps {
  byShelter: ShelterTurnAwaySummary[];
  timeline: TurnAwayTimeBucket[];
  theme: ThemeMode;
  onSelectShelter?: (shelterId: string) => void;
}

export function TurnAwayAnalyticsCharts({
  byShelter,
  timeline,
  theme,
  onSelectShelter,
}: TurnAwayAnalyticsChartsProps) {
  const gridStroke = theme === 'dark' ? '#1E2B45' : '#E2E8F0';
  const axisTick = theme === 'dark' ? '#94A3B8' : '#475569';
  const repeatedShelters = byShelter.filter((s) => s.eventCount > 1);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Turn-aways by Shelter (People vs Events) */}
        <section className="rounded-xl border border-slate-200/90 dark:border-[#1F2D47] bg-white/95 dark:bg-[#0F182A]/95 backdrop-blur-xs shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] dark:shadow-[0_4px_18px_-4px_rgba(0,0,0,0.35)] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200/90 dark:border-[#1F2D47] flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Turn-aways by Shelter
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                People turned away vs. SMS reports
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-600 dark:text-slate-400 shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
                People
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-slate-500 dark:bg-slate-400" />
                Events
              </span>
            </div>
          </div>

          <div className="p-5">
            {byShelter.length === 0 ? (
              <div className="h-[220px] flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                No turn-away reports recorded in this window.
              </div>
            ) : (
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={byShelter}
                    margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="shelterId"
                      tick={{ fill: axisTick, fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                      axisLine={{ stroke: gridStroke }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: axisTick, fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: theme === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)' }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const row = payload[0].payload as ShelterTurnAwaySummary;
                        return (
                          <div className="rounded-lg border border-slate-200/90 dark:border-[#1F2D47] bg-white/95 dark:bg-[#09101D]/95 backdrop-blur-md px-3.5 py-2.5 text-xs shadow-lg">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              <span className="font-mono">{row.shelterId}</span> · {row.shelterName}
                            </div>
                            <div className="mt-1 font-mono tabular-nums text-amber-700 dark:text-amber-400">
                              {row.totalPeople} people turned away
                            </div>
                            <div className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                              {row.eventCount} reporting {row.eventCount === 1 ? 'event' : 'events'}
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Bar
                      dataKey="totalPeople"
                      name="People Turned Away"
                      fill="#F59E0B"
                      radius={[4, 4, 0, 0]}
                      animationDuration={450}
                      cursor={onSelectShelter ? 'pointer' : 'default'}
                      onClick={(_barData, index) => {
                        const row = byShelter[index];
                        if (onSelectShelter && row?.shelterId) {
                          onSelectShelter(row.shelterId);
                        }
                      }}
                    />
                    <Bar
                      dataKey="eventCount"
                      name="Reporting Events"
                      fill={theme === 'dark' ? '#94A3B8' : '#64748B'}
                      radius={[4, 4, 0, 0]}
                      animationDuration={450}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </section>

        {/* Turn-away Activity Over Time */}
        <section className="rounded-xl border border-slate-200/90 dark:border-[#1F2D47] bg-white/95 dark:bg-[#0F182A]/95 backdrop-blur-xs shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] dark:shadow-[0_4px_18px_-4px_rgba(0,0,0,0.35)] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200/90 dark:border-[#1F2D47] flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Turn-away Activity Over Time
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                15-minute buckets of unmet demand reported via SMS
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-600 dark:text-slate-400 shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-red-600" />
                People
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-teal-600" />
                Events
              </span>
            </div>
          </div>

          <div className="p-5">
            {timeline.length === 0 ? (
              <div className="h-[220px] flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                No time-series turn-away activity in this window.
              </div>
            ) : (
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={timeline}
                    margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: axisTick, fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                      axisLine={{ stroke: gridStroke }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: axisTick, fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: theme === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)' }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const row = payload[0].payload as TurnAwayTimeBucket;
                        return (
                          <div className="rounded-lg border border-slate-200/90 dark:border-[#1F2D47] bg-white/95 dark:bg-[#09101D]/95 backdrop-blur-md px-3.5 py-2.5 text-xs shadow-lg">
                            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              Window {row.label}
                            </div>
                            <div className="mt-1 font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400">
                              {row.peopleCount} people turned away
                            </div>
                            <div className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                              {row.eventCount} {row.eventCount === 1 ? 'report' : 'reports'}
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Bar
                      dataKey="peopleCount"
                      fill="#DC2626"
                      radius={[4, 4, 0, 0]}
                      animationDuration={450}
                    />
                    <Bar
                      dataKey="eventCount"
                      fill="#0D9488"
                      radius={[4, 4, 0, 0]}
                      animationDuration={450}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Repeated Unmet Demand Highlight */}
      {repeatedShelters.length > 0 && (
        <div className="rounded-xl border border-amber-300/85 dark:border-amber-800/70 bg-gradient-to-r from-amber-50/90 via-amber-50/60 to-white/90 dark:from-amber-950/35 dark:via-amber-950/20 dark:to-[#0F182A]/90 px-4 py-3 flex flex-wrap items-center gap-2.5 text-xs shadow-2xs">
          <Repeat className="w-3.5 h-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
          <div className="text-amber-950 dark:text-amber-100">
            <span className="font-semibold">Repeated unmet demand:</span>{' '}
            {repeatedShelters.map((s, idx) => (
              <span key={s.shelterId}>
                {idx > 0 && ' · '}
                <button
                  type="button"
                  onClick={() => onSelectShelter?.(s.shelterId)}
                  className="font-mono font-semibold underline underline-offset-2 hover:text-amber-700 dark:hover:text-amber-300"
                >
                  {s.shelterId}
                </button>{' '}
                ({s.totalPeople} people across {s.eventCount} reports)
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
