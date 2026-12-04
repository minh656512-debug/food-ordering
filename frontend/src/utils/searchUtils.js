// Tiện ích tìm kiếm thông minh: chuẩn hóa tiếng Việt không dấu, xếp hạng gợi ý,
// tách đoạn khớp để highlight và lưu lịch sử tìm kiếm vào localStorage.

export const SEARCH_HISTORY_KEY = 'foodorder_search_history';
export const SEARCH_HISTORY_LIMIT = 8;

const DIACRITICS = /[\u0300-\u036f]/g;

// Chuẩn hóa 1 ký tự về dạng không dấu, chữ thường (luôn giữ độ dài 1 để map vị trí highlight)
const foldChar = (ch) => {
  const folded = ch
    .normalize('NFD')
    .replace(DIACRITICS, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
  return folded.length === 1 ? folded : folded[0] || ch.toLowerCase();
};

/** Chuẩn hóa chuỗi: bỏ dấu tiếng Việt, đ -> d, chữ thường. Độ dài giữ nguyên theo chuỗi NFC. */
export const normalizeVi = (str = '') =>
  Array.from(String(str ?? '').normalize('NFC'), foldChar).join('');

/** Chuẩn hóa từ khóa người dùng gõ (gộp khoảng trắng thừa). */
export const normalizeQuery = (str = '') => normalizeVi(str).replace(/\s+/g, ' ').trim();

/** Kiểm tra tên có chứa từ khóa (không phân biệt hoa thường / dấu). */
export const matchesQuery = (text, query) => {
  const q = normalizeQuery(query);
  if (!q) return true;
  return normalizeVi(text).includes(q);
};

/**
 * Lọc & xếp hạng gợi ý món ăn:
 *  0 - tên bắt đầu bằng từ khóa
 *  1 - một từ trong tên bắt đầu bằng từ khóa
 *  2 - tên chứa từ khóa ở giữa
 */
export const rankDishSuggestions = (dishes = [], query = '', limit = SEARCH_HISTORY_LIMIT) => {
  const q = normalizeQuery(query);
  if (!q) return [];

  const seen = new Set();
  const ranked = [];

  dishes.forEach((dish) => {
    const name = dish?.name || dish?.TenMonAn || '';
    if (!name) return;
    const id = dish?.id ?? dish?.MaMonAn ?? name;
    if (seen.has(id)) return;

    const normName = normalizeVi(name);
    const idx = normName.indexOf(q);
    if (idx === -1) return;

    seen.add(id);
    let score = 2;
    if (idx === 0) score = 0;
    else if (normName[idx - 1] === ' ') score = 1;
    ranked.push({ dish, score, idx, name });
  });

  ranked.sort(
    (a, b) => a.score - b.score || a.idx - b.idx || a.name.length - b.name.length || a.name.localeCompare(b.name, 'vi')
  );

  return ranked.slice(0, limit).map((r) => r.dish);
};

/**
 * Tách tên món thành các đoạn [{ text, match }] để in đậm phần khớp với từ khóa,
 * khớp không dấu nhưng vẫn hiển thị đúng chữ có dấu gốc.
 */
export const splitHighlight = (text = '', query = '') => {
  const source = String(text ?? '').normalize('NFC');
  const q = normalizeQuery(query);
  if (!q) return [{ text: source, match: false }];

  const chars = Array.from(source);
  const normalized = chars.map(foldChar).join('');
  const parts = [];
  let cursor = 0;
  let found = normalized.indexOf(q, cursor);

  while (found !== -1) {
    if (found > cursor) parts.push({ text: chars.slice(cursor, found).join(''), match: false });
    parts.push({ text: chars.slice(found, found + q.length).join(''), match: true });
    cursor = found + q.length;
    found = normalized.indexOf(q, cursor);
  }
  if (cursor < chars.length) parts.push({ text: chars.slice(cursor).join(''), match: false });

  return parts.length ? parts : [{ text: source, match: false }];
};

// ---------------- Lịch sử tìm kiếm (localStorage) ----------------

export const getSearchHistory = () => {
  try {
    const raw = localStorage.getItem(SEARCH_HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((t) => typeof t === 'string' && t.trim()).slice(0, SEARCH_HISTORY_LIMIT)
      : [];
  } catch {
    return [];
  }
};

const writeHistory = (list) => {
  try {
    localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(list));
  } catch {
    /* localStorage có thể bị chặn (chế độ ẩn danh) – bỏ qua */
  }
  return list;
};

/** Thêm từ khóa lên đầu danh sách, loại bỏ trùng lặp (không phân biệt dấu/hoa thường), tối đa 8 mục. */
export const addSearchHistory = (term) => {
  const clean = String(term ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return getSearchHistory();
  const key = normalizeQuery(clean);
  const next = [clean, ...getSearchHistory().filter((t) => normalizeQuery(t) !== key)].slice(
    0,
    SEARCH_HISTORY_LIMIT
  );
  return writeHistory(next);
};

export const removeSearchHistory = (term) => {
  const key = normalizeQuery(term);
  return writeHistory(getSearchHistory().filter((t) => normalizeQuery(t) !== key));
};

export const clearSearchHistory = () => writeHistory([]);
