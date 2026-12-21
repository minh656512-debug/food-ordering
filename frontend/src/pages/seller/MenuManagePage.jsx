import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Image as ImageIcon,
  Inbox,
  Loader2,
  Pencil,
  Plus,
  Search,
  Store,
  Trash2,
  Upload,
  UtensilsCrossed,
} from 'lucide-react';
import { sellerApi } from '../../api/sellerApi';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { useToast } from '../../hooks/useToast';
import { formatMoney } from '../../utils/formatMoney';
import { resolveAssetUrl } from '../../utils/apiUrl';
import { matchesQuery } from '../../utils/searchUtils';
import {
  AdminErrorBanner,
  AdminKpiCard,
  AdminModal,
  AdminPageHeader,
} from '../../components/admin/AdminUi';

const EMPTY_FORM = {
  name: '',
  categoryId: '',
  price: '',
  description: '',
  image: '',
  status: 'AVAILABLE',
};

function DishThumb({ src, alt }) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = resolveAssetUrl(src);
  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);
  return (
    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-sky-50/70 flex items-center justify-center">
      {resolvedSrc && !failed ? (
        <img
          src={resolvedSrc}
          alt={alt}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <UtensilsCrossed className="h-5 w-5 text-[#0284C7]" strokeWidth={1.6} />
      )}
    </div>
  );
}

export default function MenuManagePage() {
  const toast = useToast();

  const [shop, setShop] = useState(null);
  const [categories, setCategories] = useState([]);
  const [dishes, setDishes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [fromMock, setFromMock] = useState(false);

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [togglingId, setTogglingId] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const res = await sellerApi.getMyMenu();
      setShop(res?.data?.shop || null);
      setCategories(res?.data?.categories || []);
      setDishes(res?.data?.dishes || []);
      setFromMock(!!res?.fromMock);
    } catch (e) {
      if (!silent) setError(e?.message || 'Không thể tải thực đơn cửa hàng.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeRefresh(['dishes', 'categories', 'shops', 'sellers'], () => load({ silent: true }));

  const availableCount = useMemo(
    () => dishes.filter((d) => d.status === 'AVAILABLE').length,
    [dishes]
  );

  const filtered = useMemo(() => {
    return dishes.filter((d) => {
      if (categoryFilter !== 'ALL' && Number(d.categoryId) !== Number(categoryFilter)) return false;
      if (!query.trim()) return true;
      return matchesQuery(d.name, query) || matchesQuery(d.description, query);
    });
  }, [dishes, query, categoryFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      categoryId: categories[0]?.id ? String(categories[0].id) : '',
    });
    setModalOpen(true);
  };

  const openEdit = (dish) => {
    setEditing(dish);
    setForm({
      name: dish.name || '',
      categoryId: dish.categoryId ? String(dish.categoryId) : '',
      price: String(dish.price ?? ''),
      description: dish.description || '',
      image: dish.image || '',
      status: dish.status || 'AVAILABLE',
    });
    setModalOpen(true);
  };

  const handleUploadImage = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((f) => ({ ...f, image: reader.result }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e) => {
    e?.preventDefault();
    if (!form.name.trim() || !form.price || !form.categoryId || saving) return;
    setSaving(true);
    try {
      if (editing) {
        const res = await sellerApi.updateDish(editing.id, form);
        const cat = categories.find((c) => c.id === Number(form.categoryId));
        setDishes((prev) =>
          prev.map((d) =>
            d.id === editing.id
              ? {
                  ...d,
                  ...(res?.data || {}),
                  name: form.name.trim(),
                  description: form.description.trim(),
                  price: Number(form.price),
                  categoryId: Number(form.categoryId),
                  category: cat ? { id: cat.id, name: cat.name } : d.category,
                  image: res?.data?.image ?? form.image,
                  status: form.status,
                }
              : d
          )
        );
        toast?.success?.(`Đã cập nhật món "${form.name.trim()}"`);
      } else {
        const res = await sellerApi.createDish({ ...form, shopId: shop?.id });
        const cat = categories.find((c) => c.id === Number(form.categoryId));
        const created = {
          ...(res?.data || {}),
          categoryId: Number(form.categoryId),
          category: cat ? { id: cat.id, name: cat.name } : null,
          image: res?.data?.image ?? form.image ?? '',
          status: form.status,
        };
        setDishes((prev) => [created, ...prev]);
        toast?.success?.(`Đã thêm món "${form.name.trim()}" vào thực đơn`);
      }
      setModalOpen(false);
    } catch (err) {
      toast?.error?.(err?.message || 'Lưu món ăn thất bại');
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (dish) => {
    if (togglingId) return;
    const nextStatus = dish.status === 'AVAILABLE' ? 'UNAVAILABLE' : 'AVAILABLE';
    setTogglingId(dish.id);
    setDishes((prev) => prev.map((d) => (d.id === dish.id ? { ...d, status: nextStatus } : d)));
    try {
      await sellerApi.updateDish(dish.id, {
        name: dish.name,
        description: dish.description || '',
        price: dish.price,
        categoryId: dish.categoryId,
        status: nextStatus,
      });
      toast?.info?.(
        nextStatus === 'AVAILABLE'
          ? `Đã bật bán "${dish.name}"`
          : `Đã đánh dấu "${dish.name}" tạm hết món`
      );
    } catch (err) {
      setDishes((prev) => prev.map((d) => (d.id === dish.id ? dish : d)));
      toast?.error?.(err?.message || 'Không thể đổi trạng thái món');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await sellerApi.deleteDish(deleteTarget.id);
      setDishes((prev) => prev.filter((d) => d.id !== deleteTarget.id));
      toast?.success?.(`Đã xóa món "${deleteTarget.name}"`);
      setDeleteTarget(null);
    } catch (err) {
      toast?.error?.(err?.message || 'Không thể xóa món ăn này');
    } finally {
      setDeleting(false);
    }
  };

  const shopNotApproved = shop && shop.status !== 'OPEN' && shop.status !== 'CLOSED';

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Quản lý thực đơn"
        subtitle={
          shop?.name
            ? `Cập nhật món ăn, giá bán và tình trạng còn món của ${shop.name}.`
            : 'Thêm mới, chỉnh sửa giá và bật/tắt tình trạng phục vụ từng món ăn.'
        }
        fromMock={fromMock}
        loading={loading}
        onRefresh={load}
        actions={
          <button
            type="button"
            disabled={!shop || shopNotApproved}
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0B74E5] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0284C7] disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-4 w-4" strokeWidth={1.85} />
            Thêm món mới
          </button>
        }
      />

      <AdminErrorBanner error={error} onRetry={load} />

      {!loading && (!shop || shopNotApproved) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50/70 p-4 text-sm text-slate-800">
          <div className="flex items-center gap-3">
            <Store className="h-5 w-5 text-[#0B74E5] shrink-0" />
            <span>
              {!shop
                ? 'Bạn chưa đăng ký cửa hàng để tạo thực đơn.'
                : 'Cửa hàng đang chờ duyệt hoặc chưa được phê duyệt nên chưa thể đăng bán món.'}
            </span>
          </div>
          <Link
            to="/seller/register-shop"
            className="rounded-xl bg-[#0B74E5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0284C7]"
          >
            Kiểm tra hồ sơ quán
          </Link>
        </div>
      )}

      {/* Tóm tắt số lượng */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <AdminKpiCard
          icon={UtensilsCrossed}
          label="Tổng số món"
          value={dishes.length}
          hint="Số món trong thực đơn cửa hàng"
          accent="orange"
        />
        <AdminKpiCard
          icon={Store}
          label="Đang còn món"
          value={availableCount}
          hint="Khách hàng có thể đặt ngay"
          accent="emerald"
        />
        <AdminKpiCard
          icon={ImageIcon}
          label="Tạm hết món"
          value={dishes.length - availableCount}
          hint="Tạm ẩn khỏi danh sách đặt món"
          accent="amber"
        />
      </div>

      {/* Tìm kiếm & Lọc danh mục */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm món ăn theo tên hoặc mô tả"
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-800 placeholder-slate-400 outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCategoryFilter('ALL')}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              categoryFilter === 'ALL'
                ? 'border-[#0B74E5] bg-[#0B74E5] text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-sky-50'
            }`}
          >
            Tất cả
          </button>
          {categories.map((c) => {
            const active = String(categoryFilter) === String(c.id);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategoryFilter(String(c.id))}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-[#0B74E5] bg-[#0B74E5] text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-sky-50'
                }`}
              >
                {c.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bảng thực đơn */}
      <div className="overflow-hidden rounded-2xl border border-sky-100 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-sm">
            <thead className="bg-[#F8FBFF] text-left text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-4 py-3.5">Món ăn</th>
                <th className="px-4 py-3.5">Danh mục</th>
                <th className="px-4 py-3.5 text-right">Giá bán</th>
                <th className="px-4 py-3.5 text-center">Trạng thái</th>
                <th className="px-4 py-3.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading &&
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 5 }).map((__, j) => (
                      <td key={j} className="px-4 py-4">
                        <div className="h-4 rounded bg-slate-100" />
                      </td>
                    ))}
                  </tr>
                ))}

              {!loading &&
                filtered.map((dish) => {
                  const isAvailable = dish.status === 'AVAILABLE';
                  return (
                    <tr key={dish.id} className="hover:bg-sky-50/50 transition-colors">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3.5">
                          <DishThumb src={dish.image} alt={dish.name} />
                          <div className="min-w-0 max-w-sm">
                            <div className="font-semibold text-slate-900">{dish.name}</div>
                            <p className="text-xs text-slate-500 line-clamp-1">
                              {dish.description || 'Chưa có mô tả'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                          {dish.category?.name || 'Chưa phân loại'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-[#0B74E5] tabular-nums">
                        {formatMoney(dish.price)}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-center gap-2.5">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={isAvailable}
                            disabled={togglingId === dish.id}
                            onClick={() => toggleStatus(dish)}
                            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                              isAvailable
                                ? 'border-[#0B74E5] bg-[#0B74E5]'
                                : 'border-slate-300 bg-slate-200'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                                isAvailable ? 'translate-x-6' : 'translate-x-1'
                              }`}
                            />
                          </button>
                          <span
                            className={`text-xs font-medium w-16 ${
                              isAvailable ? 'text-emerald-700' : 'text-slate-500'
                            }`}
                          >
                            {isAvailable ? 'Còn món' : 'Hết món'}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(dish)}
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B74E5] hover:bg-sky-50 cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Sửa
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(dish)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Xóa
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>

        {!loading && filtered.length === 0 && !error && (
          <div className="flex flex-col items-center gap-2 py-14 text-slate-400">
            <Inbox className="h-9 w-9 text-sky-300" />
            <p className="text-sm font-medium text-slate-600">Chưa có món ăn phù hợp</p>
          </div>
        )}
      </div>

      {/* Modal Thêm / Sửa món ăn */}
      <AdminModal
        open={modalOpen}
        title={editing ? `Chỉnh sửa món "${editing.name}"` : 'Thêm món ăn mới'}
        subtitle="Nhập đầy đủ thông tin để món hiển thị rõ ràng tới khách hàng."
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="seller-dish-form"
              disabled={!form.name.trim() || !form.price || !form.categoryId || saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B74E5] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0284C7] disabled:opacity-50 cursor-pointer"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editing ? 'Lưu thay đổi' : 'Thêm vào thực đơn'}
            </button>
          </>
        }
      >
        <form id="seller-dish-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Tên món ăn <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                autoFocus
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Ví dụ: Cơm tấm sườn nướng"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Danh mục <span className="text-rose-500">*</span>
              </label>
              <select
                value={form.categoryId}
                onChange={(e) => setForm((f) => ({ ...f, categoryId: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Giá bán (VNĐ) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min="1000"
                step="500"
                required
                value={form.price}
                onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                placeholder="45000"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 tabular-nums outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Trạng thái bán
              </label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { key: 'AVAILABLE', label: 'Còn món' },
                  { key: 'UNAVAILABLE', label: 'Hết món' },
                ].map((st) => (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, status: st.key }))}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      form.status === st.key
                        ? 'border-[#0B74E5] bg-sky-50 text-[#0B74E5]'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Mô tả món ăn</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Thành phần, khẩu phần hoặc lưu ý cho món..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">Hình ảnh món ăn</label>
            <div className="flex flex-wrap items-center gap-3">
              <DishThumb src={form.image} alt={form.name || 'Preview'} />
              <div className="flex-1 min-w-[200px] space-y-2">
                <input
                  type="text"
                  value={form.image.startsWith('data:') ? '' : form.image}
                  onChange={(e) => setForm((f) => ({ ...f, image: e.target.value }))}
                  placeholder="Dán URL ảnh hoặc chọn ảnh từ máy..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-[#0B74E5]"
                />
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-sky-50 hover:border-sky-300 cursor-pointer">
                    <Upload className="h-3.5 w-3.5 text-[#0B74E5]" />
                    Tải ảnh từ máy
                    <input type="file" accept="image/*" onChange={handleUploadImage} className="sr-only" />
                  </label>
                  {form.image && (
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, image: '' }))}
                      className="text-xs font-medium text-rose-600 hover:underline cursor-pointer"
                    >
                      Xóa ảnh
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </form>
      </AdminModal>

      {/* Modal Xác nhận Xóa */}
      <AdminModal
        open={!!deleteTarget}
        title="Xác nhận xóa món ăn"
        subtitle={deleteTarget ? `Món "${deleteTarget.name}"` : ''}
        onClose={() => setDeleteTarget(null)}
        maxWidth="max-w-md"
        footer={
          deleteTarget && (
            <>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
                Xác nhận xóa
              </button>
            </>
          )
        }
      >
        <p className="text-sm text-slate-600">
          Bạn có chắc muốn xóa món <strong>{deleteTarget?.name}</strong> khỏi thực đơn? Nếu món đã có trong đơn hàng trước đây, bạn nên chuyển công tắc sang <strong>Hết món</strong>.
        </p>
      </AdminModal>
    </div>
  );
}
