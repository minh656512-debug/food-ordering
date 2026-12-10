const STORAGE_KEY = 'foodorder_cart_dish_preferences_v1';

const readStore = () => {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const writeStore = (map) => {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota or private mode issues
  }
};

export function getDishPreference(dishId) {
  const map = readStore();
  return map[String(dishId)] || null;
}

export function setDishPreference(dishId, pref) {
  if (!dishId) return;
  const options = Array.isArray(pref?.options) ? pref.options.filter(Boolean) : [];
  const note = String(pref?.note || '').trim();
  const map = readStore();
  if (options.length === 0 && !note) {
    delete map[String(dishId)];
  } else {
    map[String(dishId)] = { options, note };
  }
  writeStore(map);
}

export function removeDishPreference(dishId) {
  if (!dishId) return;
  const map = readStore();
  delete map[String(dishId)];
  writeStore(map);
}

export function clearAllDishPreferences() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage error
  }
}

export function formatCartPreferencesSummary(items = []) {
  const map = readStore();
  const lines = [];
  for (const it of items) {
    const dId = it.dishId || it.dish?.id;
    const pref = dId ? map[String(dId)] : null;
    if (!pref) continue;
    const parts = [];
    if (pref.options?.length) parts.push(pref.options.join(', '));
    if (pref.note) parts.push(pref.note);
    if (parts.length > 0) {
      const dishName = it.dish?.name || it.name || `Món #${dId}`;
      lines.push(`${dishName}: ${parts.join(' · ')}`);
    }
  }
  return lines.join(' | ').slice(0, 500);
}
