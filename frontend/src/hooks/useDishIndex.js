import { useEffect, useState } from 'react';
import { menuApi } from '../api/menuApi';
import { useRealtimeRefresh } from './useRealtimeRefresh';

// Bộ nhớ đệm dùng chung: chỉ tải danh sách món 1 lần cho mọi thanh tìm kiếm trong phiên làm việc
let cachedDishes = null;
let pendingRequest = null;

const PAGE_LIMIT = 50; // backend giới hạn tối đa 50 món mỗi trang
const MAX_PAGES = 10;

const extractRows = (res) => {
  const data = res?.data;
  if (Array.isArray(data)) return { rows: data, totalPages: 1 };
  return {
    rows: data?.items || [],
    totalPages: Number(data?.pagination?.totalPages) || 1
  };
};

async function loadAllDishes() {
  const first = extractRows(await menuApi.getDishes({ page: 1, limit: PAGE_LIMIT }));
  const pages = Math.min(first.totalPages, MAX_PAGES);
  if (pages <= 1) return first.rows;

  const rest = await Promise.allSettled(
    Array.from({ length: pages - 1 }, (_, i) => menuApi.getDishes({ page: i + 2, limit: PAGE_LIMIT }))
  );
  return rest.reduce(
    (all, r) => (r.status === 'fulfilled' ? all.concat(extractRows(r.value).rows) : all),
    first.rows
  );
}

/**
 * Trả về toàn bộ món ăn đang bán (dùng API GET /dishes hiện có) để gợi ý Autocomplete.
 * Nếu đã có sẵn danh sách món từ trang (fallbackDishes) thì dùng tạm trong lúc tải.
 */
export function useDishIndex(fallbackDishes) {
  const [dishes, setDishes] = useState(() => cachedDishes || fallbackDishes || []);
  const [loading, setLoading] = useState(!cachedDishes);

  useEffect(() => {
    if (cachedDishes) {
      setDishes(cachedDishes);
      setLoading(false);
      return undefined;
    }

    let alive = true;
    if (!pendingRequest) {
      pendingRequest = loadAllDishes()
        .then((rows) => {
          cachedDishes = rows;
          return rows;
        })
        .catch((err) => {
          pendingRequest = null; // cho phép thử lại ở lần mount sau
          throw err;
        });
    }

    pendingRequest
      .then((rows) => {
        if (alive) setDishes(rows);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, []);

  // Làm mới bộ nhớ đệm gợi ý món ăn khi có cập nhật thực đơn / cửa hàng realtime
  useRealtimeRefresh(['dishes', 'shops', 'restaurants'], () => {
    cachedDishes = null;
    pendingRequest = loadAllDishes()
      .then((rows) => {
        cachedDishes = rows;
        setDishes(rows);
        return rows;
      })
      .catch(() => {
        pendingRequest = null;
      });
  });

  // Khi chưa tải xong từ API, dùng danh sách món mà trang đã có
  const hasIndex = dishes && dishes.length > 0;
  return { dishes: hasIndex ? dishes : fallbackDishes || [], loading: loading && !hasIndex };
}
