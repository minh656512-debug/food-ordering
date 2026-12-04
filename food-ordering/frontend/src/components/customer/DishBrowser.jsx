import React, { useEffect, useState } from 'react';
import { menuApi } from '../../api/menuApi';
import DishCard from '../common/DishCard';
import Loading from '../common/Loading';
import Pagination from '../common/Pagination';
import { useAddToCart, useOrderNow } from '../../hooks/useAddToCart';

const PAGE_SIZE = 8;

// Danh sách món ăn có lọc danh mục + phân trang trong phong cách Tủ Kính 3D cổ điển.
export default function DishBrowser({ keyword = '', shopId = '' }) {
  const addToCart = useAddToCart();
  const orderNow = useOrderNow();
  const [categories, setCategories] = useState([]);
  const [categoryId, setCategoryId] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    menuApi.getCategories().then((res) => setCategories(res.data)).catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    setResult(null);
    setError('');
    menuApi
      .getDishes({ keyword, shopId, categoryId, page, limit: PAGE_SIZE })
      .then((res) => !cancelled && setResult(res.data))
      .catch((err) => !cancelled && setError(err?.message || 'Không tải được danh sách món ăn'));
    return () => { cancelled = true; };
  }, [keyword, shopId, categoryId, page]);

  const pickCategory = (id) => {
    setCategoryId(id);
    setPage(1);
  };

  const chip = (active) =>
    `px-5 py-2 rounded-full text-xs font-semibold transition-all duration-200 cursor-pointer ${
      active
        ? 'bg-[#1a2234]/85 border-2 border-amber-300 text-white shadow-[0_0_16px_rgba(251,191,36,0.45)]'
        : 'bg-black/40 backdrop-blur-sm border border-amber-200/35 text-amber-50/90 hover:bg-amber-950/55 hover:border-amber-300/75'
    }`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2.5">
        <button type="button" className={chip(categoryId === '')} onClick={() => pickCategory('')}>
          Tất cả món
        </button>
        {categories.map((c) => (
          <button
            type="button"
            key={c.id}
            className={chip(categoryId === c.id)}
            onClick={() => pickCategory(c.id)}
          >
            {c.name}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-950/75 backdrop-blur-md border border-rose-400/40 text-rose-100 text-sm">
          {error}
        </div>
      )}
      {!error && !result && (
        <div className="py-12 rounded-2xl bg-black/35 backdrop-blur-md border border-amber-200/20">
          <Loading />
        </div>
      )}
      {result && result.items.length === 0 && (
        <div className="p-10 rounded-2xl bg-black/40 backdrop-blur-md border border-amber-200/25 text-center text-sm text-amber-100/80">
          Không tìm thấy món ăn phù hợp.
        </div>
      )}
      {result && result.items.length > 0 && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {result.items.map((dish) => (
              <DishCard key={dish.id} dish={dish} onAddToCart={addToCart} onOrderNow={orderNow} />
            ))}
          </div>
          <Pagination
            page={result.pagination.page}
            totalPages={result.pagination.totalPages}
            onPageChange={setPage}
            classicTheme
          />
        </>
      )}
    </div>
  );
}
