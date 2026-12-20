import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ConnectionStatus,
  DashboardPayload,
  ShelterDetailPayload,
  TurnAwaysPayload,
} from '../types/alaav';

export function useLiveOperations() {
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('reconnecting');
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef<number>(0);

  const fetchDashboard = useCallback(async () => {
    try {
      const res = await fetch('/api/dashboard', { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`Backend returned ${res.status}`);
      }
      const data = (await res.json()) as DashboardPayload;
      setDashboard(data);
      setError(null);
      if (!navigator.onLine) {
        setConnectionStatus('offline');
      } else if (wsRef.current?.readyState === WebSocket.OPEN) {
        setConnectionStatus('connected');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to reach operations backend';
      setError(message);
      setConnectionStatus(navigator.onLine ? 'unavailable' : 'offline');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    let disposed = false;

    const connectWebSocket = () => {
      if (disposed) return;
      if (!navigator.onLine) {
        setConnectionStatus('offline');
        return;
      }

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const socket = new WebSocket(wsUrl);
      wsRef.current = socket;

      socket.onopen = () => {
        if (disposed) return;
        reconnectAttemptRef.current = 0;
        setConnectionStatus('connected');
        setError(null);
      };

      socket.onmessage = (event) => {
        if (disposed) return;
        try {
          const msg = JSON.parse(event.data) as {
            event: string;
            payload?: DashboardPayload;
          };
          if (msg.event === 'dashboard:sync' && msg.payload) {
            setDashboard(msg.payload);
            setLoading(false);
            setError(null);
          }
        } catch {
          // Ignore malformed frame
        }
      };

      socket.onerror = () => {
        if (disposed) return;
        setConnectionStatus(navigator.onLine ? 'reconnecting' : 'offline');
      };

      socket.onclose = () => {
        if (disposed) return;
        setConnectionStatus(navigator.onLine ? 'reconnecting' : 'offline');
        const delayMs = Math.min(10000, 1000 * 2 ** reconnectAttemptRef.current);
        reconnectAttemptRef.current += 1;
        reconnectTimerRef.current = window.setTimeout(() => {
          connectWebSocket();
        }, delayMs);
      };
    };

    connectWebSocket();

    const handleOnline = () => {
      setConnectionStatus('reconnecting');
      void fetchDashboard();
      if (!wsRef.current || wsRef.current.readyState === WebSocket.CLOSED) {
        connectWebSocket();
      }
    };

    const handleOffline = () => {
      setConnectionStatus('offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Periodic refresh every 30s to keep freshness timestamps accurate
    const refreshInterval = window.setInterval(() => {
      if (navigator.onLine) {
        void fetchDashboard();
      }
    }, 30_000);

    return () => {
      disposed = true;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.clearInterval(refreshInterval);
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      wsRef.current?.close();
    };
  }, [fetchDashboard]);

  const acknowledgeAlert = useCallback(
    async (alertId: string, coordinator = 'Night Ops Coordinator') => {
      const res = await fetch(`/api/alerts/${encodeURIComponent(alertId)}/acknowledge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ coordinator }),
      });

      const body = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        throw new Error(body.error || 'Failed to acknowledge alert');
      }
      await fetchDashboard();
    },
    [fetchDashboard]
  );

  const resolveAlert = useCallback(
    async (alertId: string, reason?: string, coordinator = 'Night Ops Coordinator') => {
      const res = await fetch(`/api/alerts/${encodeURIComponent(alertId)}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ coordinator, reason }),
      });

      const body = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        throw new Error(body.error || 'Failed to resolve alert');
      }
      await fetchDashboard();
    },
    [fetchDashboard]
  );

  const toggleWeatherSimulation = useCallback(
    async (active: boolean) => {
      const res = await fetch('/api/weather/simulation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active, actor: 'Night Ops Coordinator' }),
      });

      const body = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        throw new Error(body.error || 'Failed to update simulated weather control');
      }
      await fetchDashboard();
    },
    [fetchDashboard]
  );

  const fetchShelterDetail = useCallback(async (shelterId: string): Promise<ShelterDetailPayload> => {
    const res = await fetch(`/api/shelters/${encodeURIComponent(shelterId)}`, {
      cache: 'no-store',
    });
    if (!res.ok) {
      throw new Error('Failed to load shelter details');
    }
    return (await res.json()) as ShelterDetailPayload;
  }, []);

  const fetchTurnAways = useCallback(
    async (params: {
      range: string;
      shelterId: string;
      from?: string;
      to?: string;
    }): Promise<TurnAwaysPayload> => {
      const search = new URLSearchParams();
      search.set('range', params.range);
      search.set('shelterId', params.shelterId);
      if (params.from) search.set('from', params.from);
      if (params.to) search.set('to', params.to);

      const res = await fetch(`/api/turnaways?${search.toString()}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        throw new Error('Failed to load turn-away records');
      }
      return (await res.json()) as TurnAwaysPayload;
    },
    []
  );

  return {
    dashboard,
    loading,
    error,
    connectionStatus,
    refresh: fetchDashboard,
    acknowledgeAlert,
    resolveAlert,
    toggleWeatherSimulation,
    fetchShelterDetail,
    fetchTurnAways,
  };
}
