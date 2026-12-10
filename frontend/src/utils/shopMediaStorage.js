export const SHOP_MEDIA_KEY = 'foodorder_shop_media';
export const DISH_IMAGES_KEY = 'foodorder_dish_images';
export const SHOP_SYNC_KEY = 'foodorder_shop_updated_at';
export const SHOP_UPDATED_EVENT = 'shop-updated';

export function readStorageMap(key) {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function writeStorageMap(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function getShopMedia(shopId) {
  if (shopId == null) return {};
  const map = readStorageMap(SHOP_MEDIA_KEY);
  return map[shopId] || map[String(shopId)] || {};
}

export function saveShopMedia(shopId, patch = {}) {
  if (shopId == null) return { ok: false, media: {} };
  const map = readStorageMap(SHOP_MEDIA_KEY);
  const key = String(shopId);
  const current = map[key] || {};
  const next = { ...current };

  Object.entries(patch).forEach(([field, value]) => {
    if (value !== undefined) {
      next[field] = value;
    }
  });

  map[key] = next;
  const ok = writeStorageMap(SHOP_MEDIA_KEY, map);
  return { ok, media: next };
}

export function mergeShopWithMedia(shop) {
  if (!shop) return null;
  const media = getShopMedia(shop.id);
  const avatar =
    media.avatar !== undefined ? media.avatar : shop.avatar || shop.logoImage || '';
  const cover =
    media.cover !== undefined ? media.cover : shop.cover || shop.coverImage || '';
  const cuisineType =
    media.cuisineType !== undefined ? media.cuisineType : shop.cuisineType || '';
  const licenseImage =
    media.licenseImage !== undefined ? media.licenseImage : shop.licenseImage || '';

  return {
    ...shop,
    avatar,
    cover,
    cuisineType,
    licenseImage,
    coverImage: cover || shop.coverImage || null,
    logoImage: avatar || shop.logoImage || null,
  };
}

export function mergeDishWithLocalImage(dish) {
  if (!dish) return dish;
  const imgMap = readStorageMap(DISH_IMAGES_KEY);
  const localImg = imgMap[dish.id] || imgMap[String(dish.id)];
  return {
    ...dish,
    image: localImg || dish.image || null,
  };
}

export function notifyShopUpdated(shop = null) {
  try {
    localStorage.setItem(SHOP_SYNC_KEY, String(Date.now()));
  } catch {
    // Bỏ qua lỗi bộ nhớ / chế độ ẩn danh
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(SHOP_UPDATED_EVENT, { detail: shop }));
  }
}

export function subscribeShopUpdates(onChange) {
  if (typeof window === 'undefined' || typeof onChange !== 'function') {
    return () => {};
  }

  const handleShopEvent = (e) => onChange(e?.detail || null);
  const handleStorage = (e) => {
    if (
      !e?.key ||
      e.key === SHOP_SYNC_KEY ||
      e.key === SHOP_MEDIA_KEY ||
      e.key === DISH_IMAGES_KEY
    ) {
      onChange(null);
    }
  };
  const handleVisibility = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      onChange(null);
    }
  };

  window.addEventListener(SHOP_UPDATED_EVENT, handleShopEvent);
  window.addEventListener('storage', handleStorage);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibility);
  }

  return () => {
    window.removeEventListener(SHOP_UPDATED_EVENT, handleShopEvent);
    window.removeEventListener('storage', handleStorage);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibility);
    }
  };
}

export function compressImageFile(
  file,
  { maxWidth = 1200, maxHeight = 800, quality = 0.82 } = {}
) {
  return new Promise((resolve, reject) => {
    if (!file) {
      resolve('');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh'));
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        resolve('');
        return;
      }

      const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
      const probeCtx = canvas?.getContext ? canvas.getContext('2d') : null;

      if (file.type === 'image/svg+xml' || typeof Image === 'undefined' || !probeCtx) {
        resolve(dataUrl);
        return;
      }

      let settled = false;
      const finish = (val) => {
        if (settled) return;
        settled = true;
        resolve(val);
      };

      const timeoutId = setTimeout(() => finish(dataUrl), 2500);
      const img = new Image();
      img.onload = () => {
        clearTimeout(timeoutId);
        try {
          const width = img.naturalWidth || img.width;
          const height = img.naturalHeight || img.height;
          if (!width || !height) {
            finish(dataUrl);
            return;
          }
          const ratio = Math.min(maxWidth / width, maxHeight / height, 1);
          const targetW = Math.max(1, Math.round(width * ratio));
          const targetH = Math.max(1, Math.round(height * ratio));
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            finish(dataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const compressed = canvas.toDataURL('image/jpeg', quality);
          finish(compressed && compressed.length < dataUrl.length ? compressed : dataUrl);
        } catch {
          finish(dataUrl);
        }
      };
      img.onerror = () => {
        clearTimeout(timeoutId);
        finish(dataUrl);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
