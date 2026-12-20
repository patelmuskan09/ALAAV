import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Clock, ExternalLink, LocateFixed, MapPin } from 'lucide-react';
import type { CapacityStatus, ShelterView } from '../types/alaav';
import {
  formatDateTime,
  formatFreshness,
  getFreshnessLabel,
  getFreshnessTextClass,
  getStatusBarClass,
  getStatusHex,
  getStatusLabel,
  getStatusTextClass,
} from '../lib/format';
import type { ThemeMode } from '../hooks/useTheme';

interface ShelterActivityMapProps {
  shelters: ShelterView[];
  theme: ThemeMode;
  onInspectShelter: (shelterId: string) => void;
}

type MapFilter = 'all' | CapacityStatus | 'stale';

export function ShelterActivityMap({
  shelters,
  theme,
  onInspectShelter,
}: ShelterActivityMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const hasFittedBoundsRef = useRef(false);

  const [filter, setFilter] = useState<MapFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const critical = shelters.find((s) => s.status === 'red');
    return critical ? critical.id : shelters[0]?.id ?? null;
  });

  const counts = useMemo(
    () => ({
      all: shelters.length,
      red: shelters.filter((s) => s.status === 'red').length,
      yellow: shelters.filter((s) => s.status === 'yellow').length,
      green: shelters.filter((s) => s.status === 'green').length,
      stale: shelters.filter((s) => s.isStale).length,
    }),
    [shelters]
  );

  const filteredShelters = useMemo(() => {
    if (filter === 'all') return shelters;
    if (filter === 'stale') return shelters.filter((s) => s.isStale);
    return shelters.filter((s) => s.status === filter);
  }, [shelters, filter]);

  const selectedShelter = useMemo(() => {
    return (
      shelters.find((s) => s.id === selectedId) ||
      filteredShelters[0] ||
      shelters[0] ||
      null
    );
  }, [shelters, filteredShelters, selectedId]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [28.6448, 77.2167],
      zoom: 12,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      hasFittedBoundsRef.current = false;
    };
  }, []);

  // Render markers whenever shelters, filter, selection, or theme changes
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const coords: Array<[number, number]> = [];
    const ringStroke = theme === 'dark' ? '#080E1A' : '#FFFFFF';

    for (const shelter of filteredShelters) {
      coords.push([shelter.lat, shelter.lng]);
      const baseColor = getStatusHex(shelter.status);
      const isSelected = selectedShelter?.id === shelter.id;

      // Critical or Selected outer highlight ring
      if (shelter.status === 'red' || isSelected) {
        L.circleMarker([shelter.lat, shelter.lng], {
          radius: isSelected ? 17 : 14,
          color: baseColor,
          weight: isSelected ? 2 : 1.5,
          opacity: isSelected ? 0.85 : 0.45,
          fillColor: baseColor,
          fillOpacity: isSelected ? 0.14 : 0.05,
          interactive: false,
        }).addTo(group);
      }

      // Stale indicator dashed outer ring
      if (shelter.isStale) {
        L.circleMarker([shelter.lat, shelter.lng], {
          radius: 13,
          color: '#F59E0B',
          weight: 2,
          dashArray: '4 3',
          opacity: 0.9,
          fillOpacity: 0,
          interactive: false,
        }).addTo(group);
      }

      const marker = L.circleMarker([shelter.lat, shelter.lng], {
        radius: isSelected ? 9 : 7.5,
        color: ringStroke,
        weight: 2,
        opacity: 1,
        fillColor: baseColor,
        fillOpacity: shelter.isStale ? 0.55 : 0.95,
      });

      marker.bindTooltip(`${shelter.id} · ${shelter.name} (${shelter.freeBeds} free)`, {
        direction: 'top',
        offset: [0, -8],
      });

      marker.on('click', () => {
        setSelectedId(shelter.id);
      });

      marker.addTo(group);
    }

    if (!hasFittedBoundsRef.current && coords.length > 0) {
      map.fitBounds(L.latLngBounds(coords), { padding: [36, 36], maxZoom: 13 });
      hasFittedBoundsRef.current = true;
    }
  }, [filteredShelters, selectedShelter?.id, theme]);

  const handleFitAll = () => {
    const map = mapRef.current;
    if (!map || filteredShelters.length === 0) return;
    const bounds = L.latLngBounds(filteredShelters.map((s) => [s.lat, s.lng]));
    map.fitBounds(bounds, { padding: [36, 36], maxZoom: 13 });
  };

  const handleFocusSelected = () => {
    const map = mapRef.current;
    if (!map || !selectedShelter) return;
    map.setView([selectedShelter.lat, selectedShelter.lng], 14, { animate: true });
  };

  return (
    <section className="rounded-xl border border-slate-200/90 dark:border-[#1F2D47] bg-white/95 dark:bg-[#0F182A]/95 backdrop-blur-xs shadow-[0_2px_12px_-3px_rgba(15,23,42,0.06)] dark:shadow-[0_6px_24px_-6px_rgba(0,0,0,0.4)] overflow-hidden">
      {/* Map Header & Filters */}
      <div className="px-5 py-4 border-b border-slate-200/90 dark:border-[#1F2D47] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Delhi Shelter Network Map
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Live OpenStreetMap geospatial view · Dashed amber rings mark stale unverified reports
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100/90 dark:bg-[#09101D] border border-slate-200/80 dark:border-[#1F2D47]"
            role="group"
            aria-label="Filter map markers by shelter status"
          >
            {(
              [
                { id: 'all', label: `All (${counts.all})` },
                { id: 'red', label: `Critical (${counts.red})` },
                { id: 'yellow', label: `High (${counts.yellow})` },
                { id: 'green', label: `Available (${counts.green})` },
                { id: 'stale', label: `Stale (${counts.stale})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all whitespace-nowrap tabular-nums ${
                  filter === tab.id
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
            onClick={handleFitAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200/90 dark:border-[#1F2D47] bg-slate-50/90 dark:bg-[#09101D] text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-[#162238] transition-colors whitespace-nowrap"
          >
            <LocateFixed className="w-3.5 h-3.5" />
            <span>Reset view</span>
          </button>
        </div>
      </div>

      {/* Map + Selected Shelter Details Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-8 relative isolate">
          <div
            ref={mapContainerRef}
            className="w-full h-[360px] sm:h-[440px]"
            aria-label="Interactive OpenStreetMap of Alaav night shelters"
          />

          {/* Compact Legend Bar */}
          <div className="px-5 py-2.5 border-t border-slate-200/90 dark:border-[#1F2D47] bg-slate-50/95 dark:bg-[#09101D]/90 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-teal-600 dark:bg-teal-500" />
              <span>&lt;70% Available</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              <span>70–89% High</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600" />
              <span>&ge;90% Critical</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full border-2 border-dashed border-amber-500" />
              <span>Stale report (&ge;90m)</span>
            </span>
          </div>
        </div>

        {/* Selected Shelter Inspector Panel */}
        <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-200/90 dark:border-[#1F2D47] bg-gradient-to-b from-slate-50/40 to-white dark:from-[#0C1424] dark:to-[#0F182A] p-5 flex flex-col justify-between gap-5">
          {selectedShelter ? (
            <>
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                        {selectedShelter.id}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedShelter.zone}</span>
                    </div>
                    <h3 className="mt-1 font-display text-base font-bold text-slate-900 dark:text-white leading-snug">
                      {selectedShelter.name}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={handleFocusSelected}
                    title="Center map on selected shelter"
                    className="p-2 rounded-lg border border-slate-200 dark:border-[#1F2D47] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-white dark:hover:bg-[#162238] transition-colors"
                  >
                    <LocateFixed className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-slate-400" />
                  <span>{selectedShelter.address}</span>
                </div>

                {selectedShelter.isStale && (
                  <div className="p-3 rounded-lg border border-amber-300/80 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                    <Clock className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                    <span>
                      Unverified availability: last caretaker SMS was{' '}
                      <strong className="font-mono tabular-nums">
                        {formatFreshness(selectedShelter.staleMinutes)}
                      </strong>
                      . Confirm before routing seekers.
                    </span>
                  </div>
                )}

                <div className="p-4 rounded-xl border border-slate-200/90 dark:border-[#1F2D47] bg-white/90 dark:bg-[#09101D]/90 space-y-3 shadow-2xs">
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Free Beds
                      </div>
                      <div className="mt-0.5 font-display text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                        {selectedShelter.freeBeds}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Capacity
                      </div>
                      <div className="mt-0.5 font-display text-xl font-bold tabular-nums text-slate-700 dark:text-slate-300">
                        {selectedShelter.totalBeds}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Occupancy
                      </div>
                      <div
                        className={`mt-0.5 font-display text-xl font-bold tabular-nums ${getStatusTextClass(
                          selectedShelter.status
                        )}`}
                      >
                        {selectedShelter.occupancyPercent}%
                      </div>
                    </div>
                  </div>

                  <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${getStatusBarClass(
                        selectedShelter.status
                      )}`}
                      style={{ width: `${Math.min(100, selectedShelter.occupancyPercent)}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className={`font-semibold ${getStatusTextClass(selectedShelter.status)}`}>
                      {getStatusLabel(selectedShelter.status)}
                    </span>
                    <span className={`font-medium ${getFreshnessTextClass(selectedShelter.freshness)}`}>
                      {getFreshnessLabel(selectedShelter.freshness)} ·{' '}
                      <span className="font-mono tabular-nums">
                        {formatFreshness(selectedShelter.staleMinutes)}
                      </span>
                    </span>
                  </div>
                </div>

                <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1.5">
                  <div>
                    Last update:{' '}
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatDateTime(selectedShelter.lastUpdatedAt)}
                    </span>
                  </div>
                  <div>
                    Caretaker: {selectedShelter.caretakerName} ·{' '}
                    <span className="font-mono tabular-nums">{selectedShelter.caretakerPhone}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onInspectShelter(selectedShelter.id)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-700 active:scale-[0.99] text-white shadow-xs transition-all"
              >
                <span>Open shelter update history</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <div className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
              No shelters match the active map filter.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
