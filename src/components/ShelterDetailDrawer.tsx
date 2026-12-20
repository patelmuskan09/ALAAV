import React, { useEffect, useState } from 'react';
import { AlertTriangle, Clock, MapPin, Phone, User, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { ShelterDetailPayload } from '../types/alaav';
import {
  formatDateTime,
  formatFreshness,
  getStatusBarClass,
  getStatusLabel,
  getStatusTextClass,
} from '../lib/format';

interface ShelterDetailDrawerProps {
  shelterId: string | null;
  onClose: () => void;
  fetchShelterDetail: (id: string) => Promise<ShelterDetailPayload>;
  onAcknowledgeAlert: (alertId: string) => Promise<void>;
}

export function ShelterDetailDrawer({
  shelterId,
  onClose,
  fetchShelterDetail,
  onAcknowledgeAlert,
}: ShelterDetailDrawerProps) {
  const [detail, setDetail] = useState<ShelterDetailPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ackPendingId, setAckPendingId] = useState<string | null>(null);

  useEffect(() => {
    if (!shelterId) {
      setDetail(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchShelterDetail(shelterId)
      .then((data) => {
        if (!cancelled) {
          setDetail(data);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load shelter details');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [shelterId, fetchShelterDetail]);

  const handleAck = async (alertId: string) => {
    if (!shelterId || ackPendingId) return;
    setAckPendingId(alertId);
    try {
      await onAcknowledgeAlert(alertId);
      const refreshed = await fetchShelterDetail(shelterId);
      setDetail(refreshed);
    } catch {
      // Handled by parent error state if needed
    } finally {
      setAckPendingId(null);
    }
  };

  return (
    <AnimatePresence>
      {shelterId && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Shelter operational details"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
            onClick={onClose}
            aria-hidden="true"
          />
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.24, ease: 'easeOut' }}
            className="relative z-10 w-full max-w-xl h-full bg-white dark:bg-[#0B1220] border-l border-slate-200 dark:border-[#1F2D47] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-200 dark:border-[#1F2D47]">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                    {shelterId}
                  </span>
                  {detail && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{detail.shelter.zone}</span>
                    </>
                  )}
                </div>
                <h2 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white truncate">
                  {detail ? detail.shelter.name : 'Loading shelter record...'}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close shelter details"
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {loading && (
                <div className="space-y-4">
                  <div className="h-28 rounded-xl bg-slate-100 dark:bg-[#10192B] animate-pulse" />
                  <div className="h-36 rounded-xl bg-slate-100 dark:bg-[#10192B] animate-pulse" />
                </div>
              )}

              {error && (
                <div className="p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              {!loading && !error && detail && (
                <>
                  {detail.shelter.isStale && (
                    <div className="p-3.5 rounded-xl border border-amber-300/80 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2.5">
                      <Clock className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span>
                        Stale availability report: last caretaker SMS arrived{' '}
                        <strong className="font-mono tabular-nums">
                          {formatFreshness(detail.shelter.staleMinutes)}
                        </strong>
                        . Verify occupancy via caretaker phone.
                      </span>
                    </div>
                  )}

                  {/* Capacity Summary */}
                  <section className="p-5 rounded-xl border border-slate-200/90 dark:border-[#1F2D47] bg-slate-50/75 dark:bg-[#10192B]/90">
                    <div className="flex items-baseline justify-between gap-4">
                      <div>
                        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Current availability
                        </div>
                        <div className="mt-1 flex items-baseline gap-2">
                          <span className="font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                            {detail.shelter.freeBeds}
                          </span>
                          <span className="text-sm text-slate-500 dark:text-slate-400 tabular-nums">
                            / {detail.shelter.totalBeds} beds free
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div
                          className={`text-sm font-semibold tabular-nums ${getStatusTextClass(
                            detail.shelter.status
                          )}`}
                        >
                          {getStatusLabel(detail.shelter.status)} · {detail.shelter.occupancyPercent}%
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          Updated {formatFreshness(detail.shelter.staleMinutes)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3.5 h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${getStatusBarClass(
                          detail.shelter.status
                        )}`}
                        style={{ width: `${Math.min(100, detail.shelter.occupancyPercent)}%` }}
                      />
                    </div>

                    <div className="mt-4 pt-3.5 border-t border-slate-200/80 dark:border-[#1F2D47] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="flex items-start gap-2 text-slate-600 dark:text-slate-300">
                        <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-slate-400" />
                        <span>{detail.shelter.address}</span>
                      </div>
                      <div className="space-y-1 text-slate-600 dark:text-slate-300">
                        <div className="flex items-center gap-2">
                          <User className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                          <span>{detail.shelter.caretakerName}</span>
                        </div>
                        <div className="flex items-center gap-2 font-mono tabular-nums">
                          <Phone className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                          <span>{detail.shelter.caretakerPhone}</span>
                        </div>
                      </div>
                    </div>

                    <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
                      Availability updates are received directly from caretaker SMS messages (
                      <span className="font-mono">FREE {detail.shelter.id} &lt;BEDS&gt;</span>).
                    </p>
                  </section>

                  {/* Active Alerts for Shelter */}
                  {detail.alerts.length > 0 && (
                    <section>
                      <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2.5">
                        Shelter Alerts ({detail.alerts.length})
                      </h3>
                      <div className="divide-y divide-slate-200/80 dark:divide-[#1F2D47] border border-slate-200/90 dark:border-[#1F2D47] rounded-xl overflow-hidden bg-white dark:bg-[#10192B]">
                        {detail.alerts.map((alert) => (
                          <div key={alert.id} className="p-4 flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 text-xs">
                                <AlertTriangle
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    alert.acknowledged
                                      ? 'text-slate-400'
                                      : 'text-red-600 dark:text-red-400'
                                  }`}
                                />
                                <span className="font-medium text-slate-900 dark:text-slate-100">
                                  {alert.occupancyPercent}% Occupancy Escalation
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono text-slate-500 dark:text-slate-400">
                                  {formatDateTime(alert.createdAt)}
                                </span>
                              </div>
                              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                                {alert.reason}
                              </p>
                              {alert.acknowledged && (
                                <p className="mt-1 text-[11px] text-teal-700 dark:text-teal-400">
                                  Acknowledged by {alert.acknowledgedBy} ·{' '}
                                  <span className="font-mono">
                                    {formatDateTime(alert.acknowledgedAt)}
                                  </span>
                                </p>
                              )}
                            </div>
                            {!alert.acknowledged && (
                              <button
                                type="button"
                                disabled={ackPendingId === alert.id}
                                onClick={() => handleAck(alert.id)}
                                className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white disabled:opacity-50 transition-colors"
                              >
                                {ackPendingId === alert.id ? 'Saving...' : 'Acknowledge'}
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Recent SMS Availability Updates */}
                  <section>
                    <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2.5">
                      Recent Availability Updates
                    </h3>
                    {detail.recentUpdates.length === 0 ? (
                      <div className="p-4 text-xs text-slate-500 dark:text-slate-400 border border-slate-200/90 dark:border-[#1F2D47] rounded-xl">
                        No SMS availability updates logged yet for {detail.shelter.id}.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200/80 dark:divide-[#1F2D47] border border-slate-200/90 dark:border-[#1F2D47] rounded-xl overflow-hidden bg-white dark:bg-[#10192B]">
                        {detail.recentUpdates.map((upd) => (
                          <div
                            key={upd.id}
                            className="px-4 py-3 flex items-center justify-between gap-4 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                                {upd.freeBeds} free beds ({upd.occupancyPercent}% occupied)
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                                {upd.rawMessage} · {upd.senderPhone}
                              </div>
                            </div>
                            <span className="shrink-0 font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                              {formatDateTime(upd.createdAt)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Turn-away History */}
                  <section>
                    <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2.5">
                      Turn-away History
                    </h3>
                    {detail.turnAwayHistory.length === 0 ? (
                      <div className="p-4 text-xs text-slate-500 dark:text-slate-400 border border-slate-200/90 dark:border-[#1F2D47] rounded-xl">
                        No turn-away events reported at {detail.shelter.id}.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200/80 dark:divide-[#1F2D47] border border-slate-200/90 dark:border-[#1F2D47] rounded-xl overflow-hidden bg-white dark:bg-[#10192B]">
                        {detail.turnAwayHistory.map((ta) => (
                          <div
                            key={ta.id}
                            className="px-4 py-3 flex items-center justify-between gap-4 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-red-700 dark:text-red-400 tabular-nums">
                                {ta.count} {ta.count === 1 ? 'person' : 'people'} turned away
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                {ta.source} · <span className="font-mono">{ta.rawMessage}</span>
                              </div>
                            </div>
                            <span className="shrink-0 font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                              {formatDateTime(ta.createdAt)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
