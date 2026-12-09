import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { BASE_URL } from '../api/client';

export interface AdminRealtimePayload {
  type?: string;
  alojamientoId?: number;
  orderId?: string;
  locator?: string;
  timestamp?: string;
}

interface UseAdminRealtimeSyncOptions {
  enabled: boolean;
  onSyncTrigger: (payload?: AdminRealtimePayload) => void;
}

/**
 * Conecta al canal SSE (/api/v1/admin/realtime/stream) mediante streaming incremental
 * con XMLHttpRequest y mantiene un respaldo inteligente (15s si SSE cae, 30s si está activo),
 * replicando el comportamiento en tiempo real del Panel Web.
 */
export function useAdminRealtimeSync({
  enabled,
  onSyncTrigger,
}: UseAdminRealtimeSyncOptions): { realtimeConnected: boolean } {
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const onSyncRef = useRef(onSyncTrigger);
  onSyncRef.current = onSyncTrigger;

  useEffect(() => {
    if (!enabled) {
      setRealtimeConnected(false);
      return;
    }

    let disposed = false;
    let xhr: XMLHttpRequest | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let fallbackTimer: ReturnType<typeof setInterval> | null = null;
    let sseOpen = false;
    let tickCount = 0;
    let appState: string = AppState.currentState ?? 'active';

    const streamUrl = `${BASE_URL.replace(/\/+$/, '')}/admin/realtime/stream`;

    const clearReconnect = () => {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const closeSocket = () => {
      if (xhr) {
        xhr.onreadystatechange = null;
        xhr.onprogress = null;
        xhr.onerror = null;
        xhr.onloadend = null;
        try {
          xhr.abort();
        } catch {
          // Ignorar error al abortar XHR cerrado
        }
        xhr = null;
      }
      sseOpen = false;
    };

    const scheduleReconnect = () => {
      if (disposed || appState !== 'active') return;
      clearReconnect();
      reconnectTimer = setTimeout(() => {
        connectSse();
      }, 4000);
    };

    const connectSse = () => {
      if (disposed || appState !== 'active') return;
      closeSocket();

      try {
        const req = new XMLHttpRequest();
        xhr = req;
        let processedIndex = 0;
        let lineBuffer = '';

        req.open('GET', streamUrl, true);
        req.setRequestHeader('Accept', 'text/event-stream');
        req.setRequestHeader('Cache-Control', 'no-cache');

        req.onreadystatechange = () => {
          if (disposed) return;
          if (req.readyState >= 2 && req.status === 200 && !sseOpen) {
            sseOpen = true;
            setRealtimeConnected(true);
          }
        };

        req.onprogress = () => {
          if (disposed) return;
          if (!sseOpen && req.status === 200) {
            sseOpen = true;
            setRealtimeConnected(true);
          }

          const fullText = req.responseText || '';
          if (fullText.length <= processedIndex) return;

          const chunk = fullText.slice(processedIndex);
          processedIndex = fullText.length;
          lineBuffer += chunk;

          const lines = lineBuffer.split(/\r?\n/);
          lineBuffer = lines.pop() ?? '';

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith('data:')) continue;
            const jsonText = line.slice(5).trim();
            if (!jsonText) continue;

            try {
              const payload = JSON.parse(jsonText) as AdminRealtimePayload;
              if (payload.type === 'PING') continue;
              onSyncRef.current(payload);
            } catch {
              // Ignorar eventos no-JSON
            }
          }
        };

        req.onerror = () => {
          if (disposed) return;
          sseOpen = false;
          setRealtimeConnected(false);
          scheduleReconnect();
        };

        req.onloadend = () => {
          if (disposed) return;
          sseOpen = false;
          setRealtimeConnected(false);
          scheduleReconnect();
        };

        req.send();
      } catch {
        sseOpen = false;
        setRealtimeConnected(false);
        scheduleReconnect();
      }
    };

    connectSse();

    // Respaldo inteligente idéntico al frontend web: 15s si SSE está caído, 30s si está activo
    fallbackTimer = setInterval(() => {
      if (disposed || appState !== 'active') return;
      tickCount += 1;
      if (sseOpen && tickCount % 2 !== 0) return;
      onSyncRef.current();
    }, 15_000);

    const appSub = AppState.addEventListener('change', (nextState) => {
      appState = nextState;
      if (nextState === 'active') {
        onSyncRef.current();
        if (!sseOpen) {
          connectSse();
        }
      } else {
        clearReconnect();
        closeSocket();
        setRealtimeConnected(false);
      }
    });

    return () => {
      disposed = true;
      clearReconnect();
      if (fallbackTimer) clearInterval(fallbackTimer);
      appSub.remove();
      closeSocket();
    };
  }, [enabled]);

  return { realtimeConnected };
}
