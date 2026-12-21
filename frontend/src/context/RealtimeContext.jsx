import React, {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { USE_MOCK } from '../api/axiosClient';
import { useToast } from '../hooks/useToast';
import { resolveApiBaseUrl } from '../utils/apiUrl';
import {
  REALTIME_CLIENT_ID,
  createLocalChannel,
  parseSseChunk,
} from '../utils/realtimeClient';

export const RealtimeContext = createContext(null);

const BACKOFF_STEPS_MS = [1000, 2000, 4000, 8000, 10000];
const TOAST_COOLDOWN_MS = 3000;

const resolveToastNotice = (payload, role) => {
  if (!payload || !role) return null;
  const { action } = payload;

  if (role === 'ADMIN' || role === 'SELLER') {
    if (action === 'order.created') {
      return { type: 'info', message: 'Có đơn hàng mới vừa được đặt!' };
    }
    if (action === 'refund.updated') {
      return { type: 'info', message: 'Yêu cầu hoàn tiền vừa có cập nhật' };
    }
  }

  if (role === 'ADMIN' && action === 'account.registered') {
    return { type: 'info', message: 'Có tài khoản mới vừa đăng ký' };
  }

  if (role === 'SELLER' && action === 'seller.updated') {
    return { type: 'info', message: 'Trạng thái duyệt cửa hàng vừa được cập nhật' };
  }

  if (role === 'CUSTOMER') {
    if (action === 'order.updated') {
      return { type: 'info', message: 'Trạng thái đơn hàng vừa được cập nhật' };
    }
    if (action === 'payment.updated') {
      return { type: 'success', message: 'Trạng thái thanh toán vừa được cập nhật' };
    }
  }

  return null;
};

const matchesTopics = (subscriberTopics, eventTopics) => {
  if (!Array.isArray(eventTopics) || eventTopics.length === 0) return false;
  if (eventTopics.includes('*') || subscriberTopics.includes('*')) return true;
  return eventTopics.some((t) => subscriberTopics.includes(t));
};

export function RealtimeProvider({ user, children }) {
  const toast = useToast();
  const [connected, setConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState(null);

  const subscribersRef = useRef(new Set());
  const toastTimestampsRef = useRef(new Map());
  const roleRef = useRef(user?.role || null);
  const localChannelRef = useRef(null);
  const hasConnectedOnceRef = useRef(false);

  roleRef.current = user?.role || null;

  const dispatchEvent = useCallback(
    (payload, { showToast = true } = {}) => {
      if (!payload || typeof payload !== 'object') return;
      const topics = Array.isArray(payload.topics) ? payload.topics : [];
      if (topics.length === 0) return;

      setLastEvent(payload);

      for (const sub of subscribersRef.current) {
        if (!matchesTopics(sub.topics, topics)) continue;
        try {
          sub.handler(payload);
        } catch {
          // Không để lỗi ở 1 trang làm gián đoạn các subscriber khác
        }
      }

      if (showToast && payload.actorClientId !== REALTIME_CLIENT_ID) {
        const notice = resolveToastNotice(payload, roleRef.current);
        if (notice && toast) {
          const now = Date.now();
          const lastAt = toastTimestampsRef.current.get(payload.action) || 0;
          if (now - lastAt >= TOAST_COOLDOWN_MS) {
            toastTimestampsRef.current.set(payload.action, now);
            const fn = toast[notice.type] || toast.info;
            fn?.(notice.message);
          }
        }
      }
    },
    [toast]
  );

  const subscribe = useCallback((topics, handler) => {
    if (typeof handler !== 'function') return () => {};
    const list = (Array.isArray(topics) ? topics : [topics]).filter(Boolean);
    if (list.length === 0) return () => {};

    const entry = { topics: list, handler };
    subscribersRef.current.add(entry);
    return () => {
      subscribersRef.current.delete(entry);
    };
  }, []);

  const emitLocal = useCallback(
    (payload) => {
      const enriched = {
        ...payload,
        actorClientId: REALTIME_CLIENT_ID,
        timestamp: payload?.timestamp || new Date().toISOString(),
      };
      dispatchEvent(enriched, { showToast: false });
      localChannelRef.current?.post(enriched);
    },
    [dispatchEvent]
  );

  // Kênh đồng bộ cục bộ giữa các tab cùng trình duyệt (hữu ích cả khi USE_MOCK=true)
  useEffect(() => {
    const channel = createLocalChannel((msg) => {
      if (!msg || msg.actorClientId === REALTIME_CLIENT_ID) return;
      dispatchEvent(msg, { showToast: false });
    });
    localChannelRef.current = channel;
    return () => {
      channel.close();
      localChannelRef.current = null;
    };
  }, [dispatchEvent]);

  const authKey = `${user?.accountId ?? 'anon'}:${user?.role ?? 'anon'}`;

  useEffect(() => {
    if (USE_MOCK || typeof window === 'undefined' || typeof fetch !== 'function') {
      setConnected(false);
      return undefined;
    }

    let cancelled = false;
    let attempt = 0;
    let reconnectTimer = null;
    let activeController = null;
    let isStreamOpen = false;

    const clearReconnectTimer = () => {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const scheduleReconnect = () => {
      if (cancelled) return;
      clearReconnectTimer();
      const delay = BACKOFF_STEPS_MS[Math.min(attempt, BACKOFF_STEPS_MS.length - 1)];
      attempt += 1;
      reconnectTimer = setTimeout(() => {
        if (!cancelled) connect();
      }, delay);
    };

    const connect = async () => {
      if (cancelled) return;
      clearReconnectTimer();

      if (activeController) {
        try {
          activeController.abort();
        } catch {
          // Bỏ qua lỗi abort
        }
      }

      const controller = new AbortController();
      activeController = controller;

      let token = null;
      try {
        token = localStorage.getItem('accessToken');
      } catch {
        token = null;
      }

      const headers = {
        Accept: 'text/event-stream',
        'X-Realtime-Client-Id': REALTIME_CLIENT_ID,
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      try {
        const streamUrl = `${resolveApiBaseUrl()}/realtime/stream`;
        const response = await fetch(streamUrl, {
          method: 'GET',
          headers,
          cache: 'no-store',
          signal: controller.signal,
        });

        if (!response.ok || !response.body || typeof response.body.getReader !== 'function') {
          isStreamOpen = false;
          if (!cancelled) {
            setConnected(false);
            scheduleReconnect();
          }
          return;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';
        isStreamOpen = true;

        while (!cancelled) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          buffer = parseSseChunk(buffer, ({ event, data }) => {
            if (event === 'connected') {
              const wasReconnect = hasConnectedOnceRef.current;
              hasConnectedOnceRef.current = true;
              attempt = 0;
              setConnected(true);
              if (wasReconnect) {
                dispatchEvent(
                  {
                    topics: ['*'],
                    action: 'realtime.reconnected',
                    timestamp: new Date().toISOString(),
                  },
                  { showToast: false }
                );
              }
              return;
            }

            if (event === 'update') {
              try {
                const payload = JSON.parse(data);
                dispatchEvent(payload, { showToast: true });
              } catch {
                // Bỏ qua payload JSON không hợp lệ
              }
            }
          });
        }
      } catch (err) {
        if (err?.name === 'AbortError' || cancelled) return;
      } finally {
        if (activeController === controller) {
          activeController = null;
        }
        isStreamOpen = false;
        if (!cancelled) {
          setConnected(false);
          scheduleReconnect();
        }
      }
    };

    const handleOnlineOrVisible = () => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (!isStreamOpen) {
        attempt = 0;
        connect();
      }
    };

    window.addEventListener('online', handleOnlineOrVisible);
    document.addEventListener('visibilitychange', handleOnlineOrVisible);

    connect();

    return () => {
      cancelled = true;
      clearReconnectTimer();
      window.removeEventListener('online', handleOnlineOrVisible);
      document.removeEventListener('visibilitychange', handleOnlineOrVisible);
      if (activeController) {
        try {
          activeController.abort();
        } catch {
          // Bỏ qua lỗi abort
        }
      }
      setConnected(false);
    };
  }, [authKey, dispatchEvent]);

  const value = useMemo(
    () => ({
      connected,
      lastEvent,
      subscribe,
      emitLocal,
    }),
    [connected, lastEvent, subscribe, emitLocal]
  );

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}
