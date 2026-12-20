import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AvailabilitySnapshot } from '../types/alaav';
import type { ThemeMode } from '../hooks/useTheme';
import { formatDateTime, formatTime } from '../lib/format';

interface AvailabilityTrendChartProps {
  snapshots: AvailabilitySnapshot[];
  theme: ThemeMode;
}

type TrendMetric = 'available' | 'occupancy';

export function AvailabilityTrendChart({
  snapshots,
  theme,
}: AvailabilityTrendChartProps) {
  const [metric, setMetric] = useState<TrendMetric>('available');

  const chartData = useMemo(() => {
    return snapshots.map((snap) => ({
      ...snap,
      timeLabel: formatTime(snap.timestamp),
    }));
  }, [snapshots]);

  const gridStroke = theme === 'dark' ? '#1E2B45' : '#E2E8F0';
  const axisTick = theme === 'dark' ? '#94A3B8' : '#475569';
  const strokeColor = metric === 'available' ? '#0D9488' : '#D97706';

  return (
    <section className="rounded-xl border border-slate-200/90 dark:border-[#1F2D47] bg-white/95 dark:bg-[#0F182A]/95 backdrop-blur-xs shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] dark:shadow-[0_4px_18px_-4px_rgba(0,0,0,0.35)] overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200/90 dark:border-[#1F2D47] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Availability Trend Over Time
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Recorded from backend SMS availability snapshots ({snapshots.length} points)
          </p>
        </div>

        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100/90 dark:bg-[#09101D] border border-slate-200/80 dark:border-[#1F2D47]">
          <button
            type="button"
            onClick={() => setMetric('available')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all whitespace-nowrap ${
              metric === 'available'
                ? 'bg-white dark:bg-[#162238] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Available Beds
          </button>
          <button
            type="button"
            onClick={() => setMetric('occupancy')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all whitespace-nowrap ${
              metric === 'occupancy'
                ? 'bg-white dark:bg-[#162238] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Occupancy %
          </button>
        </div>
      </div>

      <div className="p-5">
        {chartData.length < 2 ? (
          <div className="h-[260px] flex items-center justify-center text-center text-xs text-slate-500 dark:text-slate-400 px-6">
            Historical trend points are recorded automatically each time caretaker SMS availability updates arrive.
          </div>
        ) : (
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartData}
                margin={{ top: 12, right: 12, left: -12, bottom: 4 }}
              >
                <defs>
                  <linearGradient id="alaavTrendFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={strokeColor} stopOpacity={0.3} />
                    <stop offset="95%" stopColor={strokeColor} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="timeLabel"
                  tick={{ fill: axisTick, fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                />
                <YAxis
                  domain={metric === 'occupancy' ? [0, 100] : ['auto', 'auto']}
                  tick={{ fill: axisTick, fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                  unit={metric === 'occupancy' ? '%' : ''}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const item = payload[0].payload as (typeof chartData)[number];
                    return (
                      <div className="rounded-lg border border-slate-200/90 dark:border-[#1F2D47] bg-white/95 dark:bg-[#09101D]/95 backdrop-blur-md px-3.5 py-2.5 text-xs shadow-lg">
                        <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {formatDateTime(item.timestamp)}
                        </div>
                        <div className="mt-1 font-semibold text-slate-900 dark:text-white font-mono tabular-nums">
                          {item.totalAvailableBeds} / {item.totalBeds} free beds (
                          {item.occupancyPercent}% occupied)
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                          Trigger: <span className="font-mono">{item.trigger}</span> ·{' '}
                          {item.criticalSheltersCount} critical
                        </div>
                      </div>
                    );
                  }}
                />
                <Area
                  type="monotone"
                  dataKey={metric === 'available' ? 'totalAvailableBeds' : 'occupancyPercent'}
                  stroke={strokeColor}
                  strokeWidth={2.25}
                  fill="url(#alaavTrendFill)"
                  animationDuration={450}
                  dot={{ r: 3, fill: strokeColor, strokeWidth: 0 }}
                  activeDot={{ r: 5, strokeWidth: 2, stroke: theme === 'dark' ? '#0F182A' : '#FFFFFF' }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </section>
  );
}
