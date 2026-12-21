const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

const normalizeHost = (hostname) =>
  String(hostname || '')
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '');

export const isLoopbackHost = (hostname) => LOOPBACK_HOSTS.has(normalizeHost(hostname));

const stripTrailingSlashes = (value) => {
  const trimmed = String(value || '').replace(/\/+$/, '');
  return trimmed || '/';
};

const readDefaultEnvBaseUrl = () => {
  try {
    return import.meta.env?.VITE_API_BASE_URL;
  } catch {
    return undefined;
  }
};

const readDefaultLocation = () => (typeof window !== 'undefined' ? window.location : null);

/**
 * Xác định baseURL cho API theo môi trường chạy:
 * - Mặc định / rỗng: `/api/v1` (same-origin, hoạt động tự động với mọi IP LAN qua Vite proxy hoặc Express SPA)
 * - Đường dẫn tương đối (`/api/v1`): giữ nguyên (bỏ dấu `/` cuối)
 * - URL tuyệt đối trỏ về `localhost`/`127.0.0.1`/`::1`: khi mở website bằng IP LAN sẽ tự thay hostname thành IP LAN hiện tại
 */
export const resolveApiBaseUrl = (
  rawBaseUrl = readDefaultEnvBaseUrl(),
  locationObj = readDefaultLocation()
) => {
  const raw = String(rawBaseUrl || '').trim();
  if (!raw) return '/api/v1';

  if (raw.startsWith('/')) {
    return stripTrailingSlashes(raw);
  }

  try {
    const parsed = new URL(raw);
    const currentHost = locationObj?.hostname;
    if (currentHost && isLoopbackHost(parsed.hostname) && !isLoopbackHost(currentHost)) {
      parsed.hostname = currentHost;
    }
    return stripTrailingSlashes(parsed.toString());
  } catch {
    return stripTrailingSlashes(raw);
  }
};

/**
 * Lấy origin backend từ API baseURL.
 * Nếu dùng relative `/api/v1` (same-origin), trả về chuỗi rỗng `''` để tài nguyên tải theo đúng origin hiện tại.
 */
export const getApiOrigin = (
  rawBaseUrl = readDefaultEnvBaseUrl(),
  locationObj = readDefaultLocation()
) => {
  const resolved = resolveApiBaseUrl(rawBaseUrl, locationObj);
  if (resolved.startsWith('/')) return '';
  return resolved.replace(/\/api\/v1\/?$/, '').replace(/\/+$/, '');
};

/**
 * Chuẩn hóa URL ảnh/tệp tải từ backend để hoạt động trên cả localhost và mạng LAN.
 */
export const resolveAssetUrl = (
  url,
  rawBaseUrl = readDefaultEnvBaseUrl(),
  locationObj = readDefaultLocation()
) => {
  if (!url) return '';
  const value = String(url).trim();
  if (!value) return '';

  if (/^(data:|blob:)/i.test(value)) {
    return value;
  }

  if (/^https?:/i.test(value)) {
    try {
      const parsed = new URL(value);
      const currentHost = locationObj?.hostname;
      if (currentHost && isLoopbackHost(parsed.hostname) && !isLoopbackHost(currentHost)) {
        parsed.hostname = currentHost;
        return parsed.toString();
      }
    } catch {
      return value;
    }
    return value;
  }

  const origin = getApiOrigin(rawBaseUrl, locationObj);
  return `${origin}${value.startsWith('/') ? value : `/${value}`}`;
};
