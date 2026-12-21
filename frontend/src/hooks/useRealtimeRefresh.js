import { useContext, useEffect, useRef } from 'react';
import { RealtimeContext } from '../context/RealtimeContext';

const NOOP_CONTEXT = {
  connected: false,
  lastEvent: null,
  subscribe: () => () => {},
  emitLocal: () => {},
};

export const useRealtime = () => useContext(RealtimeContext) || NOOP_CONTEXT;

/**
 * Tự động gọi hàm làm mới dữ liệu khi có sự kiện SSE khớp topic.
 * Có debounce và chống gọi chồng request (gom các sự kiện dồn dập thành 1 lượt cập nhật mượt).
 */
export const useRealtimeRefresh = (
  topics,
  onRefresh,
  { enabled = true, debounceMs = 250 } = {}
) => {
  const { subscribe } = useRealtime();
  const refreshRef = useRef(onRefresh);
  refreshRef.current = onRefresh;

  const topicsKey = Array.isArray(topics) ? topics.filter(Boolean).join('|') : String(topics || '');

  useEffect(() => {
    if (!enabled || !topicsKey) return undefined;

    const topicList = topicsKey.split('|').filter(Boolean);
    let timerId = null;
    let running = false;
    let queuedEvent = null;
    let disposed = false;

    const execute = async (event) => {
      if (disposed) return;
      if (running) {
        queuedEvent = event;
        return;
      }
      running = true;
      try {
        await refreshRef.current?.(event);
      } catch {
        // Giữ nguyên dữ liệu hiện có nếu làm mới nền gặp lỗi tạm
      } finally {
        running = false;
        if (!disposed && queuedEvent) {
          const next = queuedEvent;
          queuedEvent = null;
          schedule(next);
        }
      }
    };

    const schedule = (event) => {
      if (disposed) return;
      if (timerId) clearTimeout(timerId);
      timerId = setTimeout(() => {
        timerId = null;
        execute(event);
      }, debounceMs);
    };

    const unsubscribe = subscribe(topicList, (event) => {
      schedule(event);
    });

    return () => {
      disposed = true;
      if (timerId) clearTimeout(timerId);
      unsubscribe();
    };
  }, [subscribe, topicsKey, enabled, debounceMs]);
};
