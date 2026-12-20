import React, { useMemo, useState } from 'react';
import { ArrowDownUp, Building2, Clock, Search } from 'lucide-react';
import type { ShelterView } from '../types/alaav';
import {
  formatDateTime,
  formatFreshness,
  getFreshnessLabel,
  getFreshnessTextClass,
  getStatusBarClass,
  getStatusLabel,
  getStatusTextClass,
} from '../lib/format';

interface SheltersViewProps {
  shelters: ShelterView[];
  onInspectShelter: (shelterId: string) => void;
}

type StatusFilter = 'all' | 'green' | 'yellow' | 'red' | 'aging' | 'stale';
type SortOption =
  | 'id_asc'
  | 'occupancy_desc'
  | 'occupancy_asc'
  | 'free_asc'
  | 'free_desc';

export function SheltersView({ shelters, onInspectShelter }: SheltersViewProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('occupancy_desc');

  const counts = useMemo(() => {
    return {
      all: shelters.length,
      green: shelters.filter((s) => s.status === 'green').length,
      yellow: shelters.filter((s) => s.status === 'yellow').length,
      red: shelters.filter((s) => s.status === 'red').length,
      aging: shelters.filter((s) => s.freshness === 'aging').length,
      stale: shelters.filter((s) => s.freshness === 'stale').length,
    };
  }, [shelters]);

  const filteredAndSorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = shelters.filter((s) => {
      if (statusFilter === 'stale' && s.freshness !== 'stale') return false;
      if (statusFilter === 'aging' && s.freshness !== 'aging') return false;
      if (
        (statusFilter === 'green' ||
          statusFilter === 'yellow' ||
          statusFilter === 'red') &&
        s.status !== statusFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        s.id.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.location.toLowerCase().includes(q) ||
        s.zone.toLowerCase().includes(q)
      );
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      switch (sortBy) {
        case 'occupancy_desc':
          return b.occupancyPercent - a.occupancyPercent;
        case 'occupancy_asc':
          return a.occupancyPercent - b.occupancyPercent;
        case 'free_asc':
          return a.freeBeds - b.freeBeds;
        case 'free_desc':
          return b.freeBeds - a.freeBeds;
        case 'id_asc':
        default:
          return a.id.localeCompare(b.id);
      }
    });
    return sorted;
  }, [shelters, query, statusFilter, sortBy]);

  return (
    <div className="space-y-5">
      {/* Filter & Search Bar */}
      <div className="rounded-xl border border-slate-200/90 dark:border-[#1F2D47] bg-white/95 dark:bg-[#0F182A]/95 backdrop-blur-xs p-4 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] dark:shadow-[0_4px_18px_-4px_rgba(0,0,0,0.35)] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search shelter ID, name, or location..."
              aria-label="Search shelters"
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200/90 dark:border-[#1F2D47] bg-slate-50/90 dark:bg-[#09101D] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-shadow"
            />
          </div>

          <div
            className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100/90 dark:bg-[#09101D] border border-slate-200/80 dark:border-[#1F2D47]"
            role="group"
            aria-label="Filter shelters by capacity status or freshness"
          >
            {(
              [
                { id: 'all', label: `All (${counts.all})` },
                { id: 'green', label: `Green (${counts.green})` },
                { id: 'yellow', label: `Yellow (${counts.yellow})` },
                { id: 'red', label: `Red (${counts.red})` },
                { id: 'aging', label: `Aging (${counts.aging})` },
                { id: 'stale', label: `Stale (${counts.stale})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-all whitespace-nowrap tabular-nums ${
                  statusFilter === opt.id
                    ? 'bg-white dark:bg-[#162238] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <ArrowDownUp className="w-3.5 h-3.5 text-slate-400" />
          <label htmlFor="shelter-sort" className="text-xs text-slate-500 dark:text-slate-400">
            Sort:
          </label>
          <select
            id="shelter-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200/90 dark:border-[#1F2D47] bg-slate-50/90 dark:bg-[#09101D] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            <option value="occupancy_desc">Occupancy (High to Low)</option>
            <option value="occupancy_asc">Occupancy (Low to High)</option>
            <option value="free_asc">Available Beds (Low to High)</option>
            <option value="free_desc">Available Beds (High to Low)</option>
            <option value="id_asc">Shelter ID (A–Z)</option>
          </select>
        </div>
      </div>

      {/* Shelters Operational Table */}
      <div className="rounded-xl border border-slate-200/90 dark:border-[#1F2D47] bg-white/95 dark:bg-[#0F182A]/95 backdrop-blur-xs shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] dark:shadow-[0_4px_18px_-4px_rgba(0,0,0,0.35)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200/90 dark:border-[#1F2D47] flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200">
            <Building2 className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span className="tabular-nums">
              Showing {filteredAndSorted.length} of {shelters.length} shelters
            </span>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Click any row to inspect live SMS history
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200/90 dark:border-[#1F2D47] text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-[#09101D]/60">
                <th className="py-3 px-5">ID</th>
                <th className="py-3 px-4">Shelter Name</th>
                <th className="py-3 px-4">Location</th>
                <th className="py-3 px-4 text-right">Capacity</th>
                <th className="py-3 px-4 text-right">Free Beds</th>
                <th className="py-3 px-4 w-44">Occupancy</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-5 text-right">Data Freshness</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-[#1F2D47] text-xs">
              {filteredAndSorted.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-5 text-center">
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      No shelters match the active filters
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Adjust your search query or status filter to inspect all shelters.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        setStatusFilter('all');
                      }}
                      className="mt-3 px-3.5 py-2 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white shadow-xs transition-colors"
                    >
                      Reset filters
                    </button>
                  </td>
                </tr>
              ) : (
                filteredAndSorted.map((shelter) => (
                  <tr
                    key={shelter.id}
                    onClick={() => onInspectShelter(shelter.id)}
                    className="cursor-pointer hover:bg-slate-50/90 dark:hover:bg-[#152138]/80 transition-colors"
                  >
                    <td className="py-3.5 px-5 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      {shelter.id}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-slate-900 dark:text-white">
                        {shelter.name}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {shelter.zone}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">
                      {shelter.location}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {shelter.totalBeds}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          shelter.isStale
                            ? 'text-slate-400 dark:text-slate-500'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {shelter.freeBeds}
                      </span>
                      {shelter.isStale && (
                        <span className="block text-[10px] text-red-600 dark:text-red-400">
                          Unverified
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden min-w-[68px]">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${getStatusBarClass(
                              shelter.status
                            )} ${shelter.isStale ? 'opacity-55' : ''}`}
                            style={{ width: `${Math.min(100, shelter.occupancyPercent)}%` }}
                          />
                        </div>
                        <span className="font-mono tabular-nums w-9 text-right text-slate-800 dark:text-slate-200">
                          {shelter.occupancyPercent}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className={`font-semibold ${getStatusTextClass(shelter.status)}`}>
                        {getStatusLabel(shelter.status)}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <div
                        className={`inline-flex items-center justify-end gap-1 font-semibold ${getFreshnessTextClass(
                          shelter.freshness
                        )}`}
                      >
                        {shelter.isStale && <Clock className="w-3 h-3" />}
                        {getFreshnessLabel(shelter.freshness)} ·{' '}
                        <span className="font-mono tabular-nums">
                          {formatFreshness(shelter.staleMinutes)}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                        {formatDateTime(shelter.lastUpdatedAt)}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
