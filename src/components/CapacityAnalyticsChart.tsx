import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { OverviewMetrics, ShelterView } from '../types/alaav';
import type { ThemeMode } from '../hooks/useTheme';
import { getStatusHex, getStatusLabel } from '../lib/format';

interface CapacityAnalyticsChartProps {
  shelters: ShelterView[];
  metrics: OverviewMetrics;
  theme: ThemeMode;
  onInspectShelter: (shelterId: string) => void;
}

type ChartMetric = 'occupancy' | 'freeBeds';
type ChartSort = 'occupancy_desc' | 'free_desc' | 'id_asc';

export function CapacityAnalyticsChart({
  shelters,
  metrics,
  theme,
  onInspectShelter,
}: CapacityAnalyticsChartProps) {
  const [metric, setMetric] = useState<ChartMetric>('occupancy');
  const [sortBy, setSortBy] = useState<ChartSort>('occupancy_desc');

  const chartData = useMemo(() => {
    const sorted = [...shelters].sort((a, b) => {
      if (sortBy === 'free_desc') return b.freeBeds - a.freeBeds;
      if (sortBy === 'id_asc') return a.id.localeCompare(b.id);
      return b.occupancyPercent - a.occupancyPercent;
    });
    return sorted.map((s) => ({
      id: s.id,
      name: s.name,
      zone: s.zone,
      occupancyPercent: s.occupancyPercent,
      freeBeds: s.freeBeds,
      totalBeds: s.totalBeds,
      status: s.status,
      isStale: s.isStale,
    }));
  }, [shelters, sortBy]);

  const gridStroke = theme === 'dark' ? '#1E2B45' : '#E2E8F0';
  const axisTick = theme === 'dark' ? '#94A3B8' : '#475569';

  return (
    <section className="rounded-xl border border-slate-200/90 dark:border-[#1F2D47] bg-white/95 dark:bg-[#0F182A]/95 backdrop-blur-xs shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] dark:shadow-[0_4px_18px_-4px_rgba(0,0,0,0.35)] overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200/90 dark:border-[#1F2D47] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Capacity Utilization by Shelter
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Network utilization {metrics.overallOccupancyPercent}% ·{' '}
            <span className="text-red-600 dark:text-red-400 font-semibold">
              {metrics.criticalSheltersCount} critical
            </span>{' '}
            · Click any bar to inspect
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100/90 dark:bg-[#09101D] border border-slate-200/80 dark:border-[#1F2D47]">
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
            <button
              type="button"
              onClick={() => setMetric('freeBeds')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all whitespace-nowrap ${
                metric === 'freeBeds'
                  ? 'bg-white dark:bg-[#162238] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Free Beds
            </button>
          </div>

          <select
            aria-label="Sort capacity chart"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as ChartSort)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200/90 dark:border-[#1F2D47] bg-slate-50/90 dark:bg-[#09101D] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            <option value="occupancy_desc">Sort: Highest Occupancy</option>
            <option value="free_desc">Sort: Most Free Beds</option>
            <option value="id_asc">Sort: Shelter ID</option>
          </select>
        </div>
      </div>

      <div className="p-5">
        {chartData.length === 0 ? (
          <div className="h-[260px] flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
            No shelter capacity data available.
          </div>
        ) : (
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 12, right: 12, left: -12, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="id"
                  tick={{ fill: axisTick, fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                />
                <YAxis
                  domain={metric === 'occupancy' ? [0, 100] : [0, 'auto']}
                  tick={{ fill: axisTick, fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                  unit={metric === 'occupancy' ? '%' : ''}
                />
                <Tooltip
                  cursor={{ fill: theme === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const item = payload[0].payload as (typeof chartData)[number];
                    return (
                      <div className="rounded-lg border border-slate-200/90 dark:border-[#1F2D47] bg-white/95 dark:bg-[#09101D]/95 backdrop-blur-md px-3.5 py-2.5 text-xs shadow-lg">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          <span className="font-mono">{item.id}</span> · {item.name}
                        </div>
                        <div className="mt-1 space-y-0.5 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          <div>
                            Occupancy: {item.occupancyPercent}% ({getStatusLabel(item.status)})
                          </div>
                          <div>
                            Available: {item.freeBeds} / {item.totalBeds} beds
                          </div>
                          {item.isStale && (
                            <div className="text-amber-600 dark:text-amber-400">
                              Stale report (unverified)
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  }}
                />
                {metric === 'occupancy' && (
                  <ReferenceLine
                    y={90}
                    stroke="#DC2626"
                    strokeDasharray="4 4"
                    label={{
                      value: '90% Critical',
                      position: 'insideTopRight',
                      fill: '#DC2626',
                      fontSize: 10,
                    }}
                  />
                )}
                <Bar
                  dataKey={metric === 'occupancy' ? 'occupancyPercent' : 'freeBeds'}
                  radius={[4, 4, 0, 0]}
                  cursor="pointer"
                  animationDuration={450}
                  onClick={(_barData, index) => {
                    const row = chartData[index];
                    if (row?.id) {
                      onInspectShelter(row.id);
                    }
                  }}
                >
                  {chartData.map((entry) => (
                    <Cell
                      key={entry.id}
                      fill={getStatusHex(entry.status)}
                      fillOpacity={entry.isStale ? 0.55 : 0.92}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </section>
  );
}
