/**
 * Mã định danh duy nhất cho tab trình duyệt hiện tại.
 * Không dùng crypto.randomUUID() vì HTTP mạng LAN (http://192.168.x.x) không phải secure context.
 */
export const REALTIME_CLIENT_ID = `tab_${Date.now().toString(36)}_${Math.random()
  .toString(36)
  .slice(2, 10)}`;

/**
 * Tách các frame SSE hoàn chỉnh từ luồng dữ liệu text theo từng chunk.
 * Trả về phần dư chưa hoàn chỉnh để nối vào chunk tiếp theo.
 */
export const parseSseChunk = (buffer, onMessage) => {
  const normalized = String(buffer ?? '');
  const parts = normalized.split(/\r?\n\r?\n/);
  const remainder = parts.pop() ?? '';

  for (const block of parts) {
    if (!block) continue;
    const lines = block.split(/\r?\n/);
    let id = null;
    let event = 'message';
    const dataLines = [];

    for (const rawLine of lines) {
      if (!rawLine || rawLine.startsWith(':')) continue;
      const colonIdx = rawLine.indexOf(':');
      const field = colonIdx === -1 ? rawLine : rawLine.slice(0, colonIdx);
      let value = colonIdx === -1 ? '' : rawLine.slice(colonIdx + 1);
      if (value.startsWith(' ')) value = value.slice(1);

      if (field === 'id') id = value;
      else if (field === 'event') event = value;
      else if (field === 'data') dataLines.push(value);
    }

    if (dataLines.length > 0 && typeof onMessage === 'function') {
      onMessage({
        id,
        event,
        data: dataLines.join('\n'),
      });
    }
  }

  return remainder;
};

/**
 * Kênh BroadcastChannel tùy chọn để đồng bộ tức thì giữa các tab cùng trình duyệt.
 */
export const createLocalChannel = (onEvent) => {
  if (typeof window === 'undefined' || typeof window.BroadcastChannel !== 'function') {
    return { post: () => {}, close: () => {} };
  }

  let channel = null;
  try {
    channel = new window.BroadcastChannel('foodorder-realtime');
    channel.onmessage = (e) => {
      if (e?.data && typeof onEvent === 'function') {
        onEvent(e.data);
      }
    };
  } catch {
    return { post: () => {}, close: () => {} };
  }

  return {
    post: (payload) => {
      try {
        channel.postMessage(payload);
      } catch {
        // Bỏ qua lỗi BroadcastChannel
      }
    },
    close: () => {
      try {
        channel.close();
      } catch {
        // Bỏ qua lỗi đóng kênh
      }
    },
  };
};
