import React, { useState } from 'react';
import { Award, Eye, Search, Store } from 'lucide-react';
import { formatMoney } from '../../../utils/formatMoney';
import { AdminModal } from '../AdminUi';

const SHOP_STATUS_META = {
  OPEN: { label: 'Đang hoạt động', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  CLOSED: { label: 'Tạm đóng', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  PENDING_APPROVAL: { label: 'Chờ duyệt', cls: 'bg-[#EAF6FF] text-[#0868C5] border-[#E4EFF8]' },
  REJECTED: { label: 'Đã từ chối', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  LOCKED: { label: 'Bị khóa', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export default function StoreCommissionTable({
  stores = [],
  pagination = { page: 1, totalPages: 1, total: 0 },
  summary = null,
  loading = false,
  search = '',
  onSearchChange,
  sort = 'commission_desc',
  onSortChange,
  onPageChange,
  selectedShopId = null,
  onSelectShop,
}) {
  const [modalShop, setModalShop] = useState(null);

  const handleInspect = (shop) => {
    setModalShop(shop);
    onSelectShop?.(shop);
  };

  return (
    <>
      <section className="rounded-2xl border border-[#E4EFF8] bg-white p-5 sm:p-6 shadow-[0_8px_24px_rgba(8,120,223,0.06)] space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#E4EFF8] pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAF6FF] text-[#0878DF]">
              <Award className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Thống kê hoa hồng các cửa hàng
              </h2>
              <p className="text-xs text-slate-500">
                Hoa hồng sàn 3% trên doanh thu món ăn của từng cửa hàng · Tổng sàn hưởng:{' '}
                <strong className="text-[#0878DF] tabular-nums">
                  {formatMoney(summary?.platformCommission ?? 0)}
                </strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => onSearchChange?.(e.target.value)}
                placeholder="Tìm cửa hàng..."
                aria-label="Tìm cửa hàng thống kê hoa hồng"
                className="w-44 sm:w-52 rounded-xl border border-[#E4EFF8] bg-white pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0878DF] focus:outline-none"
              />
            </div>

            <select
              aria-label="Sắp xếp hoa hồng cửa hàng"
              value={sort}
              onChange={(e) => onSortChange?.(e.target.value)}
              className="rounded-xl border border-[#E4EFF8] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-[#0878DF] focus:outline-none cursor-pointer"
            >
              <option value="commission_desc">Hoa hồng cao nhất</option>
              <option value="commission_asc">Hoa hồng thấp nhất</option>
              <option value="revenue_desc">Doanh thu cao nhất</option>
              <option value="revenue_asc">Doanh thu thấp nhất</option>
            </select>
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
            <table className="w-full min-w-[920px] text-sm">
              <thead className="border-b border-[#E4EFF8] text-left text-xs font-semibold text-slate-500">
                <tr>
                  <th className="py-2.5 pr-3">STT</th>
                  <th className="py-2.5 pr-3">Tên cửa hàng</th>
                  <th className="py-2.5 pr-3 text-right">Tổng đơn hợp lệ</th>
                  <th className="py-2.5 pr-3 text-right">Doanh thu tính hoa hồng</th>
                  <th className="py-2.5 pr-3 text-center">Tỷ lệ hoa hồng</th>
                  <th className="py-2.5 pr-3 text-right">Hoa hồng sàn được hưởng</th>
                  <th className="py-2.5 pr-3 text-right">Doanh thu cửa hàng được hưởng</th>
                  <th className="py-2.5 pr-3 text-right">Tiền hoàn trả</th>
                  <th className="py-2.5 text-right">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4EFF8]">
                {stores.map((shop, idx) => {
                  const st = SHOP_STATUS_META[shop.status] || {
                    label: shop.status || '—',
                    cls: 'bg-slate-100 text-slate-600 border-slate-200',
                  };
                  const stt = ((pagination?.page || 1) - 1) * (pagination?.limit || 10) + idx + 1;
                  const active = selectedShopId && Number(selectedShopId) === Number(shop.shopId);

                  return (
                    <tr
                      key={shop.shopId ?? idx}
                      onClick={() => handleInspect(shop)}
                      className={`transition-colors cursor-pointer ${
                        active ? 'bg-[#EAF6FF]' : 'hover:bg-[#EAF6FF]/60'
                      }`}
                    >
                      <td className="py-3 pr-3 font-bold text-slate-700 tabular-nums">{stt}</td>
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#0878DF] hover:underline">
                            {shop.name}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleInspect(shop);
                            }}
                            title={`Xem chi tiết hoa hồng ${shop.name}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E4EFF8] bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:border-[#0878DF] hover:text-[#0878DF] cursor-pointer"
                          >
                            <Eye className="h-3 w-3" />
                            Chi tiết
                          </button>
                        </div>
                      </td>
                      <td className="py-3 pr-3 text-right font-semibold text-slate-800 tabular-nums">
                        {(shop.eligibleOrders ?? 0).toLocaleString('vi-VN')}
                      </td>
                      <td className="py-3 pr-3 text-right font-semibold text-slate-900 tabular-nums">
                        {formatMoney(shop.commissionableRevenue ?? 0)}
                      </td>
                      <td className="py-3 pr-3 text-center">
                        <span className="inline-flex rounded-full bg-[#EAF6FF] px-2.5 py-0.5 text-xs font-bold text-[#0878DF] tabular-nums">
                          {Number(shop.commissionRate ?? 3)}%
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-right font-bold text-[#0878DF] tabular-nums">
                        {formatMoney(shop.platformCommission ?? 0)}
                      </td>
                      <td className="py-3 pr-3 text-right font-bold text-emerald-700 tabular-nums">
                        {formatMoney(shop.storeNetEarnings ?? 0)}
                      </td>
                      <td className="py-3 pr-3 text-right text-rose-600 font-medium tabular-nums">
                        {formatMoney(shop.totalRefunded ?? 0)}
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

        {pagination && pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-[#E4EFF8] pt-3 text-xs text-slate-500">
            <span>
              Trang {pagination.page} / {pagination.totalPages} ({pagination.total} cửa hàng)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1 || loading}
                onClick={() => onPageChange?.(pagination.page - 1)}
                className="rounded-lg border border-[#E4EFF8] px-3 py-1 font-semibold text-slate-700 hover:bg-[#EAF6FF] disabled:opacity-50 cursor-pointer"
              >
                Trước
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages || loading}
                onClick={() => onPageChange?.(pagination.page + 1)}
                className="rounded-lg border border-[#E4EFF8] px-3 py-1 font-semibold text-slate-700 hover:bg-[#EAF6FF] disabled:opacity-50 cursor-pointer"
              >
                Sau
              </button>
            </div>
          </div>
        )}
      </section>

      <AdminModal
        open={!!modalShop}
        title={modalShop ? `Đối soát hoa hồng: ${modalShop.name}` : 'Chi tiết hoa hồng cửa hàng'}
        subtitle={`Chủ cửa hàng: ${modalShop?.sellerName || '—'} · Đã lọc danh sách đơn hàng chi tiết bên dưới`}
        onClose={() => setModalShop(null)}
        footer={
          <button
            type="button"
            onClick={() => setModalShop(null)}
            className="rounded-xl bg-[#0878DF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0868C5] cursor-pointer"
          >
            Xem danh sách đơn bên dưới
          </button>
        }
      >
        {modalShop && (
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-[#EAF6FF]/70 p-3">
              <div className="text-xs text-slate-500">Doanh thu tính hoa hồng</div>
              <div className="mt-1 font-bold text-slate-900 tabular-nums">
                {formatMoney(modalShop.commissionableRevenue ?? 0)}
              </div>
            </div>
            <div className="rounded-xl bg-[#EAF6FF]/70 p-3">
              <div className="text-xs text-slate-500">
                Hoa hồng sàn ({Number(modalShop.commissionRate ?? 3)}%)
              </div>
              <div className="mt-1 font-bold text-[#0878DF] tabular-nums">
                {formatMoney(modalShop.platformCommission ?? 0)}
              </div>
            </div>
            <div className="rounded-xl bg-emerald-50/70 p-3">
              <div className="text-xs text-slate-500">Doanh thu cửa hàng được hưởng</div>
              <div className="mt-1 font-bold text-emerald-700 tabular-nums">
                {formatMoney(modalShop.storeNetEarnings ?? 0)}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Đơn hợp lệ / Tiền hoàn trả</div>
              <div className="mt-1 font-semibold text-slate-800 tabular-nums">
                {modalShop.eligibleOrders ?? 0} đơn · {formatMoney(modalShop.totalRefunded ?? 0)}
              </div>
            </div>
          </div>
        )}
      </AdminModal>
    </>
  );
}
