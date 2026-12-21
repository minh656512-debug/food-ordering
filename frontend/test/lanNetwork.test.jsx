import { afterEach, describe, expect, it, vi } from 'vitest';
import { getApiOrigin, resolveApiBaseUrl, resolveAssetUrl } from '../src/utils/apiUrl';
import { copyTextToClipboard } from '../src/utils/clipboard';

describe('Tương thích mạng LAN (apiUrl & clipboard)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('resolveApiBaseUrl dùng relative /api/v1 mặc định và rewrite loopback khi mở bằng IP LAN', () => {
    expect(resolveApiBaseUrl('', { hostname: '192.168.1.253' })).toBe('/api/v1');
    expect(resolveApiBaseUrl('/api/v1/', { hostname: '192.168.1.253' })).toBe('/api/v1');
    expect(
      resolveApiBaseUrl('http://localhost:5001/api/v1', { hostname: '192.168.1.253' })
    ).toBe('http://192.168.1.253:5001/api/v1');
    expect(resolveApiBaseUrl('http://localhost:5001/api/v1', { hostname: 'localhost' })).toBe(
      'http://localhost:5001/api/v1'
    );
    expect(
      resolveApiBaseUrl('https://api.example.com/api/v1/', { hostname: '192.168.1.253' })
    ).toBe('https://api.example.com/api/v1');
  });

  it('getApiOrigin và resolveAssetUrl xử lý đúng relative, loopback LAN, https, data/blob', () => {
    expect(getApiOrigin('/api/v1', { hostname: '192.168.1.253' })).toBe('');
    expect(getApiOrigin('http://localhost:5001/api/v1', { hostname: '192.168.1.253' })).toBe(
      'http://192.168.1.253:5001'
    );

    expect(
      resolveAssetUrl('/uploads/reviews/a.jpg', '/api/v1', { hostname: '192.168.1.253' })
    ).toBe('/uploads/reviews/a.jpg');
    expect(
      resolveAssetUrl(
        'uploads/reviews/a.jpg',
        'http://localhost:5001/api/v1',
        { hostname: '192.168.1.253' }
      )
    ).toBe('http://192.168.1.253:5001/uploads/reviews/a.jpg');
    expect(
      resolveAssetUrl(
        'http://localhost:5001/database/anh/com-tam-suon.jpg',
        '/api/v1',
        { hostname: '192.168.1.253' }
      )
    ).toBe('http://192.168.1.253:5001/database/anh/com-tam-suon.jpg');
    expect(
      resolveAssetUrl('https://qr.sepay.vn/img?acc=1', '/api/v1', { hostname: '192.168.1.253' })
    ).toBe('https://qr.sepay.vn/img?acc=1');
    expect(resolveAssetUrl('data:image/png;base64,abc', '/api/v1')).toBe('data:image/png;base64,abc');
    expect(resolveAssetUrl('blob:http://192.168.1.253/123', '/api/v1')).toBe(
      'blob:http://192.168.1.253/123'
    );
  });

  it('copyTextToClipboard dùng navigator.clipboard khi ở secure context', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    const originalSecure = window.isSecureContext;

    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true });

    try {
      const result = await copyTextToClipboard('GIAM20');
      expect(result).toBe(true);
      expect(writeText).toHaveBeenCalledWith('GIAM20');
    } finally {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: originalClipboard });
      Object.defineProperty(window, 'isSecureContext', { configurable: true, value: originalSecure });
    }
  });

  it('copyTextToClipboard fallback sang execCommand khi HTTP LAN không có navigator.clipboard', async () => {
    const originalClipboard = navigator.clipboard;
    const originalSecure = window.isSecureContext;
    const originalExec = document.execCommand;
    const execSpy = vi.fn(() => true);

    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    Object.defineProperty(window, 'isSecureContext', { configurable: true, value: false });
    document.execCommand = execSpy;

    try {
      const result = await copyTextToClipboard('DH123456');
      expect(result).toBe(true);
      expect(execSpy).toHaveBeenCalledWith('copy');
    } finally {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: originalClipboard });
      Object.defineProperty(window, 'isSecureContext', { configurable: true, value: originalSecure });
      document.execCommand = originalExec;
    }
  });
});
