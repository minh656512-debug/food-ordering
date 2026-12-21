import React, { useState } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseSseChunk } from '../src/utils/realtimeClient';
import { ToastProvider } from '../src/context/ToastContext';

describe('Realtime SSE Sync (parseSseChunk, useRealtimeRefresh, RealtimeProvider)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it('parseSseChunk tách chính xác event cắt ngang chunk, CRLF, multi-line data và bỏ qua ping', () => {
    const received = [];
    let rest = parseSseChunk(': ping 123\r\n\r\nid: 7\r\nevent: update\r\ndata: {"a":', (m) =>
      received.push(m)
    );
    expect(received).toHaveLength(0);
    expect(rest).toContain('id: 7');

    rest = parseSseChunk(`${rest}1}\r\ndata: line2\r\n\r\n`, (m) => received.push(m));
    expect(rest).toBe('');
    expect(received).toEqual([
      {
        id: '7',
        event: 'update',
        data: '{"a":1}\nline2',
      },
    ]);
  });

  it('useRealtimeRefresh gom burst nhiều sự kiện (debounce) và xếp hàng 1 lần nếu request đang chạy', async () => {
    vi.useFakeTimers();
    const { RealtimeContext } = await import('../src/context/RealtimeContext');
    const { useRealtimeRefresh } = await import('../src/hooks/useRealtimeRefresh');

    const listeners = new Set();
    const subscribe = (topics, handler) => {
      const entry = { topics, handler };
      listeners.add(entry);
      return () => listeners.delete(entry);
    };
    const emit = (payload) => {
      for (const entry of listeners) {
        if (payload.topics.some((t) => entry.topics.includes(t))) {
          entry.handler(payload);
        }
      }
    };

    let resolveFirst;
    let calls = 0;
    const onRefresh = vi.fn(() => {
      calls += 1;
      if (calls === 1) {
        return new Promise((resolve) => {
          resolveFirst = resolve;
        });
      }
      return Promise.resolve();
    });

    function Probe() {
      useRealtimeRefresh(['orders'], onRefresh, { debounceMs: 100 });
      return <div>probe</div>;
    }

    render(
      <RealtimeContext.Provider value={{ connected: true, lastEvent: null, subscribe, emitLocal: () => {} }}>
        <Probe />
      </RealtimeContext.Provider>
    );

    // Topic không khớp -> bỏ qua
    act(() => {
      emit({ topics: ['categories'], action: 'category.updated' });
      vi.advanceTimersByTime(150);
    });
    expect(onRefresh).toHaveBeenCalledTimes(0);

    // 3 sự kiện liên tiếp -> gom thành 1 lần gọi
    act(() => {
      emit({ topics: ['orders'], action: 'order.created' });
      emit({ topics: ['orders'], action: 'order.updated' });
      emit({ topics: ['orders'], action: 'order.updated' });
      vi.advanceTimersByTime(100);
    });
    expect(onRefresh).toHaveBeenCalledTimes(1);

    // Có sự kiện mới khi lần 1 đang in-flight -> chờ xong rồi gọi thêm 1 lần
    act(() => {
      emit({ topics: ['orders'], action: 'order.updated' });
      vi.advanceTimersByTime(150);
    });
    expect(onRefresh).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveFirst();
      await Promise.resolve();
    });
    act(() => {
      vi.advanceTimersByTime(120);
    });
    expect(onRefresh).toHaveBeenCalledTimes(2);
  });

  it('RealtimeProvider kết nối SSE stream, báo connected=true và tự cập nhật subscriber khi nhận event: update', async () => {
    vi.doMock('../src/api/axiosClient', () => ({ USE_MOCK: false }));
    const { RealtimeProvider } = await import('../src/context/RealtimeContext');
    const { useRealtime, useRealtimeRefresh } = await import('../src/hooks/useRealtimeRefresh');

    const encoder = new TextEncoder();
    let streamController;
    const readable = new ReadableStream({
      start(controller) {
        streamController = controller;
      },
    });

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      body: readable,
    });

    function DashboardProbe() {
      const { connected } = useRealtime();
      const [count, setCount] = useState(0);
      useRealtimeRefresh(['orders'], () => setCount((c) => c + 1), { debounceMs: 10 });
      return (
        <div>
          <span data-testid="status">{connected ? 'LIVE' : 'OFFLINE'}</span>
          <span data-testid="count">{count}</span>
        </div>
      );
    }

    render(
      <ToastProvider>
        <RealtimeProvider user={{ accountId: 1, role: 'ADMIN' }}>
          <DashboardProbe />
        </RealtimeProvider>
      </ToastProvider>
    );

    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));

    act(() => {
      streamController.enqueue(
        encoder.encode('event: connected\ndata: {"clientId":"c1","authenticated":true}\n\n')
      );
    });

    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('LIVE'));

    act(() => {
      streamController.enqueue(
        encoder.encode(
          'id: 1\nevent: update\ndata: {"id":1,"topics":["orders","statistics"],"action":"order.created","actorClientId":"other-tab"}\n\n'
        )
      );
    });

    await waitFor(() => expect(screen.getByTestId('count').textContent).toBe('1'));

    act(() => {
      streamController.close();
    });
  });
});
