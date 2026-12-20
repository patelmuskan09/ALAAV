import React, { useEffect, useState } from 'react';
import { Building2, Calendar, Filter, MessageSquare, UserX, Users } from 'lucide-react';
import type { ShelterView, TurnAwaysPayload } from '../types/alaav';
import type { ThemeMode } from '../hooks/useTheme';
import { AnimatedNumber } from './AnimatedNumber';
import { TurnAwayAnalyticsCharts } from './TurnAwayAnalyticsCharts';
import { formatDateTime } from '../lib/format';

interface TurnAwaysViewProps {
  shelters: ShelterView[];
  theme: ThemeMode;
  liveRefreshKey: string;
  fetchTurnAways: (params: {
    range: string;
    shelterId: string;
    from?: string;
    to?: string;
  }) => Promise<TurnAwaysPayload>;
  onInspectShelter: (shelterId: string) => void;
}

export function TurnAwaysView({
  shelters,
  theme,
  liveRefreshKey,
  fetchTurnAways,
  onInspectShelter,
}: TurnAwaysViewProps) {
  const [range, setRange] = useState<'tonight' | 'today' | '7d' | 'all'>('tonight');
  const [shelterId, setShelterId] = useState<string>('ALL');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [data, setData] = useState<TurnAwaysPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchTurnAways({
      range: fromDate || toDate ? 'all' : range,
      shelterId,
      from: fromDate || undefined,
      to: toDate || undefined,
    })
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load turn-away records');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [range, shelterId, fromDate, toDate, liveRefreshKey, fetchTurnAways]);

  const maxShelterPeople = data?.shelterBreakdown[0]?.totalPeople || 1;

  return (
    <div className="space-y-6">
      {/* Summary Metrics distinguishing People Turned Away vs Events */}
      <section
        aria-label="Unmet demand summary"
        className="grid grid-cols-1 sm:grid-cols-3 gap-4"
      >
        <div className="rounded-xl border border-amber-200/90 dark:border-amber-900/50 bg-gradient-to-br from-white via-white to-amber-50/75 dark:from-[#0F182A] dark:via-[#0F182A] dark:to-amber-950/25 backdrop-blur-xs p-5 shadow-[0_2px_12px_-3px_rgba(217,119,6,0.10)] dark:shadow-[0_4px_18px_-4px_rgba(0,0,0,0.35)] flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-amber-800 dark:text-amber-300">
              Total People Turned Away
            </div>
            <div className="mt-2 font-display text-3xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
              {data ? <AnimatedNumber value={data.totalPeopleTurnedAway} /> : '—'}
            </div>
            <div className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
              Sum of individuals unable to get a bed
            </div>
          </div>
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/12 text-amber-700 dark:text-amber-400 border border-amber-500/20">
            <UserX className="w-4 h-4" />
          </span>
        </div>

        <div className="rounded-xl border border-slate-200/90 dark:border-[#1F2D47] bg-white/95 dark:bg-[#0F182A]/95 backdrop-blur-xs p-5 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] dark:shadow-[0_4px_18px_-4px_rgba(0,0,0,0.35)] flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Reporting Events
            </div>
            <div className="mt-2 font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
              {data ? <AnimatedNumber value={data.totalEvents} /> : '—'}
            </div>
            <div className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
              Discrete SMS turn-away messages logged
            </div>
          </div>
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700/60">
            <MessageSquare className="w-4 h-4" />
          </span>
        </div>

        <div className="rounded-xl border border-slate-200/90 dark:border-[#1F2D47] bg-white/95 dark:bg-[#0F182A]/95 backdrop-blur-xs p-5 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] dark:shadow-[0_4px_18px_-4px_rgba(0,0,0,0.35)] flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Shelters Reporting Turn-aways
            </div>
            <div className="mt-2 font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
              {data ? <AnimatedNumber value={data.shelterBreakdown.length} /> : '—'}
            </div>
            <div className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
              Locations experiencing overflow demand
            </div>
          </div>
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700/60">
            <Building2 className="w-4 h-4" />
          </span>
        </div>
      </section>

      {/* Filter Bar */}
      <div className="rounded-xl border border-slate-200/90 dark:border-[#1F2D47] bg-white/95 dark:bg-[#0F182A]/95 backdrop-blur-xs p-4 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] dark:shadow-[0_4px_18px_-4px_rgba(0,0,0,0.35)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div
            className="flex items-center gap-1 p-1 rounded-lg bg-slate-100/90 dark:bg-[#09101D] border border-slate-200/80 dark:border-[#1F2D47]"
            role="group"
            aria-label="Filter turn-away time window"
          >
            {(
              [
                { id: 'tonight', label: 'Tonight' },
                { id: 'today', label: 'Today' },
                { id: '7d', label: '7 Days' },
                { id: 'all', label: 'All' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setFromDate('');
                  setToDate('');
                  setRange(opt.id);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all whitespace-nowrap ${
                  range === opt.id && !fromDate && !toDate
                    ? 'bg-white dark:bg-[#162238] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              aria-label="Filter by shelter"
              value={shelterId}
              onChange={(e) => setShelterId(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200/90 dark:border-[#1F2D47] bg-slate-50/90 dark:bg-[#09101D] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              <option value="ALL">All Shelters</option>
              {shelters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id} · {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Calendar className="w-3.5 h-3.5 text-slate-400" />
          <label className="text-slate-500 dark:text-slate-400" htmlFor="ta-from">
            From
          </label>
          <input
            id="ta-from"
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200/90 dark:border-[#1F2D47] bg-slate-50/90 dark:bg-[#09101D] text-slate-900 dark:text-white font-mono text-xs"
          />
          <label className="text-slate-500 dark:text-slate-400" htmlFor="ta-to">
            To
          </label>
          <input
            id="ta-to"
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200/90 dark:border-[#1F2D47] bg-slate-50/90 dark:bg-[#09101D] text-slate-900 dark:text-white font-mono text-xs"
          />
          {(fromDate || toDate) && (
            <button
              type="button"
              onClick={() => {
                setFromDate('');
                setToDate('');
              }}
              className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline ml-1"
            >
              Clear dates
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/95 dark:bg-red-950/35 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Turn-away Charts connected to filtered data */}
      {data && (
        <TurnAwayAnalyticsCharts
          byShelter={data.shelterBreakdown}
          timeline={data.timeline}
          theme={theme}
          onSelectShelter={(id) =>
            setShelterId((prev) => (prev === id ? 'ALL' : id))
          }
        />
      )}

      {/* Breakdown + Individual Events */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-4 rounded-xl border border-slate-200/90 dark:border-[#1F2D47] bg-white/95 dark:bg-[#0F182A]/95 backdrop-blur-xs shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] dark:shadow-[0_4px_18px_-4px_rgba(0,0,0,0.35)] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200/90 dark:border-[#1F2D47]">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Shelter-wise Breakdown
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Unmet demand ranked by total people turned away
            </p>
          </div>

          {loading ? (
            <div className="p-4 space-y-3">
              <div className="h-12 rounded-lg bg-slate-100 dark:bg-[#09101D] animate-pulse" />
              <div className="h-12 rounded-lg bg-slate-100 dark:bg-[#09101D] animate-pulse" />
            </div>
          ) : !data || data.shelterBreakdown.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No turn-away records in this window.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80 dark:divide-[#1F2D47]">
              {data.shelterBreakdown.map((row) => (
                <button
                  key={row.shelterId}
                  type="button"
                  onClick={() =>
                    setShelterId((prev) =>
                      prev === row.shelterId ? 'ALL' : row.shelterId
                    )
                  }
                  className={`w-full text-left px-5 py-3.5 hover:bg-slate-50/90 dark:hover:bg-[#152138]/75 transition-colors ${
                    shelterId === row.shelterId ? 'bg-amber-50/50 dark:bg-amber-950/20' : ''
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                        {row.shelterId}
                      </span>
                      <span className="ml-2 text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                        {row.shelterName}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono tabular-nums text-xs font-bold text-amber-700 dark:text-amber-400">
                      {row.totalPeople} people
                    </span>
                  </div>

                  <div className="mt-2 flex items-center gap-3">
                    <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-500 dark:bg-amber-400 transition-all duration-300"
                        style={{
                          width: `${Math.round((row.totalPeople / maxShelterPeople) * 100)}%`,
                        }}
                      />
                    </div>
                    <span className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {row.eventCount} {row.eventCount === 1 ? 'event' : 'events'}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-8 rounded-xl border border-slate-200/90 dark:border-[#1F2D47] bg-white/95 dark:bg-[#0F182A]/95 backdrop-blur-xs shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] dark:shadow-[0_4px_18px_-4px_rgba(0,0,0,0.35)] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200/90 dark:border-[#1F2D47] flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Individual Reporting Events
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Chronological unmet-demand SMS reports
              </p>
            </div>
            <Users className="w-4 h-4 text-slate-400" />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/90 dark:border-[#1F2D47] text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-[#09101D]/60">
                  <th className="py-3 px-5">Shelter</th>
                  <th className="py-3 px-4 text-right">People Reported</th>
                  <th className="py-3 px-4">Reporting Source</th>
                  <th className="py-3 px-5 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-[#1F2D47] text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={4} className="py-10 px-5 text-center text-slate-500">
                      Loading turn-away records...
                    </td>
                  </tr>
                ) : !data || data.records.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="py-10 px-5 text-center text-slate-500 dark:text-slate-400"
                    >
                      No turn-away events match the selected filters.
                    </td>
                  </tr>
                ) : (
                  data.records.map((rec) => (
                    <tr
                      key={rec.id}
                      onClick={() => onInspectShelter(rec.shelterId)}
                      className="cursor-pointer hover:bg-slate-50/90 dark:hover:bg-[#152138]/80 transition-colors"
                    >
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-slate-900 dark:text-white">
                            {rec.shelterId}
                          </span>
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {rec.shelterName}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {rec.zone}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-bold text-amber-700 dark:text-amber-400 whitespace-nowrap">
                        +{rec.count} {rec.count === 1 ? 'person' : 'people'}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="text-slate-800 dark:text-slate-200">{rec.source}</div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {rec.rawMessage} · {rec.senderPhone}
                        </div>
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {formatDateTime(rec.createdAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
