import type { CapacityStatus, FreshnessTier } from '../types/alaav';

export function formatTime(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatDateTime(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return `${date.toLocaleDateString([], {
    day: '2-digit',
    month: 'short',
  })} · ${date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })}`;
}

export function formatFreshness(staleMinutes: number): string {
  if (staleMinutes < 1) return 'Just now';
  if (staleMinutes < 60) return `${staleMinutes}m ago`;
  const hours = Math.floor(staleMinutes / 60);
  const mins = staleMinutes % 60;
  return mins > 0 ? `${hours}h ${mins}m ago` : `${hours}h ago`;
}

export function getStatusLabel(status: CapacityStatus): string {
  switch (status) {
    case 'red':
      return 'Critical';
    case 'yellow':
      return 'High';
    case 'green':
      return 'Available';
  }
}

export function getStatusBarClass(status: CapacityStatus): string {
  switch (status) {
    case 'red':
      return 'bg-red-600 dark:bg-red-500';
    case 'yellow':
      return 'bg-amber-500 dark:bg-amber-400';
    case 'green':
      return 'bg-teal-600 dark:bg-teal-400';
  }
}

export function getStatusTextClass(status: CapacityStatus): string {
  switch (status) {
    case 'red':
      return 'text-red-700 dark:text-red-400';
    case 'yellow':
      return 'text-amber-700 dark:text-amber-400';
    case 'green':
      return 'text-teal-700 dark:text-teal-400';
  }
}

export function getStatusHex(status: CapacityStatus): string {
  switch (status) {
    case 'red':
      return '#DC2626';
    case 'yellow':
      return '#D97706';
    case 'green':
      return '#0D9488';
  }
}

export function getFreshnessLabel(freshness: FreshnessTier): string {
  switch (freshness) {
    case 'fresh':
      return 'Fresh';
    case 'aging':
      return 'Aging';
    case 'stale':
      return 'Stale';
  }
}

export function getFreshnessTextClass(freshness: FreshnessTier): string {
  switch (freshness) {
    case 'fresh':
      return 'text-teal-700 dark:text-teal-400';
    case 'aging':
      return 'text-amber-700 dark:text-amber-400';
    case 'stale':
      return 'text-red-700 dark:text-red-400';
  }
}
