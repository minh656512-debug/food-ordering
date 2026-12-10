import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Search, Star, Store } from 'lucide-react';
import { formatMoney } from '../../../utils/formatMoney';
import { AdminModal } from '../AdminUi';

const SHOP_STATUS_META = {
  OPEN: { label: 'Đang hoạt động', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  CLOSED: { label: 'Tạm đóng', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  PENDING_APPROVAL: { label: 'Chờ duyệt', cls: 'bg-[#EAF6FF] text-[#0868C5] border-[#E4EFF8]' },
  REJECTED: { label: 'Đã từ chối', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  LOCKED: { label: 'Bị khóa', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export default function TopStoresTable({
  stores = [],
  loading = false,
  search = '',
  onSearchChange,
  sort = 'revenue_desc',
  onSortChange,
}) {
  const [selectedShop, setSelectedShop] = useState(null);

  return (
    <>
      <section className="rounded-2xl border border-[#E4EFF8] bg-white p-5 sm:p-6 shadow-[0_8px_24px_rgba(8,120,223,0.06)] space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#E4EFF8] pb-4">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EAF6FF] text-[#0878DF]">
              <Store className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">Cửa hàng có doanh thu cao nhất</h2>
              <p className="text-xs text-slate-500">Xếp hạng doanh thu thực tế theo bộ lọc thời gian</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Tìm tên cửa hàng..."
                aria-label="Tìm cửa hàng doanh thu cao"
                className="w-44 sm:w-52 rounded-xl border border-[#E4EFF8] bg-white pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0878DF] focus:outline-none"
              />
            </div>

            <select
              aria-label="Sắp xếp cửa hàng"
              value={sort}
              onChange={(e) => onSortChange(e.target.value)}
              className="rounded-xl border border-[#E4EFF8] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-[#0878DF] focus:outline-none cursor-pointer"
            >
              <option value="revenue_desc">Doanh thu cao nhất</option>
              <option value="revenue_asc">Doanh thu thấp nhất</option>
              <option value="orders_desc">Tổng đơn nhiều nhất</option>
            </select>

            <Link
              to="/admin/sellers"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0878DF] hover:underline ml-1"
            >
              Quản lý quán <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="overflow-x-auto">
          {loading ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-10 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : stores.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">
              Không có cửa hàng nào phù hợp trong khoảng thời gian đã chọn.
            </p>
          ) : (
            <table className="w-full min-w-[760px] text-sm">
              <thead className="border-b border-[#E4EFF8] text-left text-xs font-semibold text-slate-500">
                <tr>
                  <th className="py-2.5 pr-3">STT</th>
                  <th className="py-2.5 pr-3">Tên cửa hàng</th>
                  <th className="py-2.5 pr-3">Người bán</th>
                  <th className="py-2.5 pr-3 text-right">Tổng đơn hàng</th>
                  <th className="py-2.5 pr-3 text-right">Đơn hoàn thành</th>
                  <th className="py-2.5 pr-3 text-right">Doanh thu</th>
                  <th className="py-2.5 pr-3 text-center">Đánh giá</th>
                  <th className="py-2.5 text-right">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4EFF8]">
                {stores.map((shop, idx) => {
                  const st = SHOP_STATUS_META[shop.status] || {
                    label: shop.status,
                    cls: 'bg-slate-100 text-slate-600 border-slate-200',
                  };
                  return (
                    <tr
                      key={shop.shopId ?? idx}
                      onClick={() => setSelectedShop(shop)}
                      className="transition-colors hover:bg-[#EAF6FF]/50 cursor-pointer"
                    >
                      <td className="py-3 pr-3 font-bold text-slate-700 tabular-nums">{idx + 1}</td>
                      <td className="py-3 pr-3 font-semibold text-[#0878DF] hover:underline">
                        {shop.name}
                      </td>
                      <td className="py-3 pr-3 text-slate-700">{shop.sellerName || '—'}</td>
                      <td className="py-3 pr-3 text-right tabular-nums text-slate-700">
                        {(shop.totalOrders ?? shop.orders ?? 0).toLocaleString('vi-VN')}
                      </td>
                      <td className="py-3 pr-3 text-right tabular-nums text-slate-700">
                        {(shop.completedOrders ?? shop.orders ?? 0).toLocaleString('vi-VN')}
                      </td>
                      <td className="py-3 pr-3 text-right font-bold text-[#0878DF] tabular-nums">
                        {formatMoney(shop.revenue)}
                      </td>
                      <td className="py-3 pr-3 text-center">
                        {shop.averageRating ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 tabular-nums">
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                            {shop.averageRating} ({shop.reviewCount || 0})
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">Chưa có</span>
                        )}
                      </td>
                      <td className="py-3 text-right">
                        <span
                          className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${st.cls}`}
                        >
                          {st.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <AdminModal
        open={!!selectedShop}
        title={selectedShop?.name || 'Chi tiết cửa hàng'}
        subtitle={`Chủ cửa hàng: ${selectedShop?.sellerName || '—'}`}
        onClose={() => setSelectedShop(null)}
        footer={
          <>
            <Link
              to={`/restaurants/${selectedShop?.shopId}`}
              className="rounded-xl border border-[#E4EFF8] bg-white px-4 py-2 text-xs font-semibold text-[#0878DF] hover:bg-[#EAF6FF]"
            >
              Xem trang cửa hàng
            </Link>
            <button
              type="button"
              onClick={() => setSelectedShop(null)}
              className="rounded-xl bg-[#0878DF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0868C5] cursor-pointer"
            >
              Đóng
            </button>
          </>
        }
      >
        {selectedShop && (
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-[#EAF6FF]/60 p-3">
              <div className="text-xs text-slate-500">Doanh thu trong kỳ</div>
              <div className="mt-1 font-bold text-[#0878DF] tabular-nums">
                {formatMoney(selectedShop.revenue)}
              </div>
            </div>
            <div className="rounded-xl bg-[#EAF6FF]/60 p-3">
              <div className="text-xs text-slate-500">Đơn hoàn thành / Tổng đơn</div>
              <div className="mt-1 font-bold text-slate-900 tabular-nums">
                {selectedShop.completedOrders ?? 0} / {selectedShop.totalOrders ?? 0}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Đánh giá trung bình</div>
              <div className="mt-1 font-semibold text-slate-800">
                {selectedShop.averageRating ? `${selectedShop.averageRating} sao (${selectedShop.reviewCount} lượt)` : 'Chưa có đánh giá'}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Trạng thái</div>
              <div className="mt-1 font-semibold text-slate-800">
                {SHOP_STATUS_META[selectedShop.status]?.label || selectedShop.status}
              </div>
            </div>
          </div>
        )}
      </AdminModal>
    </>
  );
}
