import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CakeSlice,
  Coffee,
  Cookie,
  Eye,
  EyeOff,
  Flame,
  Inbox,
  Layers,
  Loader2,
  Pencil,
  Pizza,
  Plus,
  Search,
  Soup,
  Tag,
  Trash2,
  Utensils,
} from 'lucide-react';
import { adminApi } from '../../api/adminApi';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { useToast } from '../../hooks/useToast';
import { matchesQuery } from '../../utils/searchUtils';
import {
  AdminErrorBanner,
  AdminKpiCard,
  AdminModal,
  AdminPageHeader,
} from '../../components/admin/AdminUi';

const CATEGORY_ICONS = [
  { key: 'utensils', label: 'Món chính', Icon: Utensils },
  { key: 'soup', label: 'Món nước', Icon: Soup },
  { key: 'coffee', label: 'Đồ uống', Icon: Coffee },
  { key: 'cookie', label: 'Ăn vặt', Icon: Cookie },
  { key: 'cake', label: 'Tráng miệng', Icon: CakeSlice },
  { key: 'pizza', label: 'Đồ nhanh', Icon: Pizza },
  { key: 'flame', label: 'Bán chạy', Icon: Flame },
  { key: 'tag', label: 'Khác', Icon: Tag },
];

const iconOf = (key) => CATEGORY_ICONS.find((i) => i.key === key)?.Icon || Utensils;

const EMPTY_FORM = { name: '', description: '', icon: 'utensils', status: 'VISIBLE' };

export default function CategoryManagePage() {
  const toast = useToast();

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [fromMock, setFromMock] = useState(false);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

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
      const res = await adminApi.getCategories();
      setCategories(res?.data?.items || []);
      setFromMock(!!res?.fromMock);
    } catch (e) {
      if (!silent) setError(e?.message || 'Không thể tải danh sách danh mục món ăn.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeRefresh(['categories', 'dishes'], () => load({ silent: true }));

  const totalDishes = useMemo(
    () => categories.reduce((sum, c) => sum + (Number(c.dishCount) || 0), 0),
    [categories]
  );
  const visibleCount = useMemo(
    () => categories.filter((c) => c.status !== 'HIDDEN').length,
    [categories]
  );

  const filtered = useMemo(() => {
    return categories.filter((c) => {
      const isHidden = c.status === 'HIDDEN';
      if (statusFilter === 'VISIBLE' && isHidden) return false;
      if (statusFilter === 'HIDDEN' && !isHidden) return false;
      if (!query.trim()) return true;
      return matchesQuery(c.name, query) || matchesQuery(c.description, query);
    });
  }, [categories, query, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (cat) => {
    setEditing(cat);
    setForm({
      name: cat.name || '',
      description: cat.description || '',
      icon: cat.icon || 'utensils',
      status: cat.status || 'VISIBLE',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e?.preventDefault();
    if (!form.name.trim() || saving) return;
    setSaving(true);
    try {
      if (editing) {
        const res = await adminApi.updateCategory(editing.id, form);
        const updated = res?.data;
        setCategories((prev) =>
          prev.map((c) =>
            c.id === editing.id
              ? {
                  ...c,
                  ...(updated || {}),
                  name: updated?.name || form.name.trim(),
                  description: updated?.description ?? form.description.trim(),
                  icon: form.icon,
                  status: form.status,
                  dishCount: c.dishCount,
                }
              : c
          )
        );
        toast?.success?.(`Đã cập nhật danh mục "${form.name.trim()}"`);
      } else {
        const res = await adminApi.createCategory(form);
        const created = res?.data;
        if (created) {
          setCategories((prev) => [...prev, { ...created, icon: form.icon, status: form.status }]);
        } else {
          await load();
        }
        toast?.success?.(`Đã thêm danh mục "${form.name.trim()}"`);
      }
      setModalOpen(false);
    } catch (err) {
      toast?.error?.(err?.message || 'Lưu danh mục thất bại');
    } finally {
      setSaving(false);
    }
  };

  const toggleVisibility = async (cat) => {
    const nextStatus = cat.status === 'HIDDEN' ? 'VISIBLE' : 'HIDDEN';
    try {
      await adminApi.updateCategory(cat.id, {
        name: cat.name,
        description: cat.description || '',
        icon: cat.icon || 'utensils',
        status: nextStatus,
      });
      setCategories((prev) =>
        prev.map((c) => (c.id === cat.id ? { ...c, status: nextStatus } : c))
      );
      toast?.info?.(
        nextStatus === 'VISIBLE'
          ? `Đã bật hiển thị "${cat.name}"`
          : `Đã tạm ẩn danh mục "${cat.name}"`
      );
    } catch (err) {
      toast?.error?.(err?.message || 'Không thể đổi trạng thái hiển thị');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await adminApi.deleteCategory(deleteTarget.id);
      setCategories((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      toast?.success?.(`Đã xóa danh mục "${deleteTarget.name}"`);
      setDeleteTarget(null);
    } catch (err) {
      toast?.error?.(err?.message || 'Không thể xóa danh mục đang có món ăn');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Quản lý danh mục món ăn"
        subtitle="Thêm, chỉnh sửa, sắp xếp biểu tượng và kiểm soát trạng thái hiển thị các nhóm món ăn."
        fromMock={fromMock}
        loading={loading}
        onRefresh={load}
        actions={
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0B74E5] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#0284C7] active:scale-[0.98] transition-all cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Thêm danh mục mới
          </button>
        }
      />

      <AdminErrorBanner error={error} onRetry={load} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <AdminKpiCard
          icon={Layers}
          label="Tổng danh mục"
          value={categories.length}
          hint="Nhóm món phân loại trên toàn sàn"
          accent="orange"
          delay={0}
        />
        <AdminKpiCard
          icon={Eye}
          label="Đang hiển thị"
          value={visibleCount}
          hint="Khách hàng có thể lọc trên trang chủ"
          accent="emerald"
          delay={0.04}
        />
        <AdminKpiCard
          icon={Utensils}
          label="Tổng món thuộc danh mục"
          value={totalDishes}
          hint="Tổng số món ăn đang phân loại"
          accent="sky"
          delay={0.08}
        />
      </div>

      {/* Thanh tìm kiếm & lọc trạng thái */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm theo tên danh mục hoặc mô tả..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-800 placeholder-slate-400 outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { key: 'ALL', label: 'Tất cả' },
            { key: 'VISIBLE', label: 'Hiển thị' },
            { key: 'HIDDEN', label: 'Đang ẩn' },
          ].map((f) => {
            const active = statusFilter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setStatusFilter(f.key)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-[#0B74E5] bg-[#0B74E5] text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-sky-50'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bảng danh mục */}
      <div className="overflow-hidden rounded-2xl border border-sky-100 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] text-sm">
            <thead className="bg-[#F8FBFF] text-left text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-4 py-3.5">Tên danh mục</th>
                <th className="px-4 py-3.5">Mô tả</th>
                <th className="px-4 py-3.5 text-center">Số lượng món</th>
                <th className="px-4 py-3.5">Trạng thái hiển thị</th>
                <th className="px-4 py-3.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading &&
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 5 }).map((__, j) => (
                      <td key={j} className="px-4 py-4">
                        <div className="h-4 animate-pulse rounded bg-slate-100" />
                      </td>
                    ))}
                  </tr>
                ))}

              {!loading &&
                filtered.map((cat) => {
                  const IconComp = iconOf(cat.icon);
                  const isHidden = cat.status === 'HIDDEN';

                  return (
                    <tr key={cat.id} className="hover:bg-sky-50/50 transition-colors">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-100 bg-sky-50 text-[#0B74E5]">
                            <IconComp className="h-5 w-5" strokeWidth={1.8} />
                          </span>
                          <div>
                            <div className="font-bold text-slate-900">{cat.name}</div>
                            <div className="text-xs text-slate-400 tabular-nums">Mã #{cat.id}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-600 max-w-xs">
                        {cat.description || <span className="text-slate-400">Chưa có mô tả</span>}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <span className="inline-flex items-center justify-center rounded-full border border-sky-200 bg-sky-50 px-3 py-0.5 text-xs font-bold text-[#0B74E5] tabular-nums">
                          {cat.dishCount ?? 0} món
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => toggleVisibility(cat)}
                          title="Nhấn để đổi trạng thái hiển thị"
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                            isHidden
                              ? 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100/70'
                          }`}
                        >
                          {isHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          {isHidden ? 'Đang ẩn' : 'Hiển thị'}
                        </button>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(cat)}
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B74E5] hover:bg-sky-50 cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Sửa
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(cat)}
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
            <p className="text-sm font-medium text-slate-600">Chưa có danh mục phù hợp</p>
          </div>
        )}
      </div>

      {/* Modal Thêm / Sửa danh mục */}
      <AdminModal
        open={modalOpen}
        title={editing ? `Chỉnh sửa danh mục "${editing.name}"` : 'Thêm danh mục món ăn mới'}
        subtitle="Quản lý tên hiển thị, mô tả ngắn, biểu tượng và trạng thái danh mục."
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="category-form"
              disabled={!form.name.trim() || saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B74E5] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0284C7] disabled:opacity-50 cursor-pointer"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editing ? 'Lưu thay đổi' : 'Tạo danh mục'}
            </button>
          </>
        }
      >
        <form id="category-form" onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Tên danh mục <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              autoFocus
              maxLength={100}
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Ví dụ: Cơm văn phòng, Bún - Phở - Mì..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Mô tả ngắn</label>
            <textarea
              rows={2}
              maxLength={255}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Mô tả ngắn gọn các món ăn trong danh mục..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Biểu tượng nhóm món</label>
            <div className="grid grid-cols-4 gap-2">
              {CATEGORY_ICONS.map(({ key, label, Icon }) => {
                const selected = form.icon === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, icon: key }))}
                    className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 text-xs font-medium transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#0B74E5] bg-sky-50 text-[#0B74E5]'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span className="truncate max-w-full">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Trạng thái hiển thị</label>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { key: 'VISIBLE', label: 'Hiển thị trên hệ thống', Icon: Eye },
                { key: 'HIDDEN', label: 'Tạm ẩn danh mục', Icon: EyeOff },
              ].map(({ key, label, Icon }) => {
                const active = form.status === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, status: key }))}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'border-[#0B74E5] bg-sky-50 text-[#0B74E5]'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </form>
      </AdminModal>

      {/* Modal Xác nhận xóa */}
      <AdminModal
        open={!!deleteTarget}
        title="Xác nhận xóa danh mục"
        subtitle={deleteTarget ? `Danh mục "${deleteTarget.name}"` : ''}
        onClose={() => setDeleteTarget(null)}
        maxWidth="max-w-md"
        footer={
          deleteTarget && (
            <>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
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
        {deleteTarget && (
          <div className="space-y-3 text-sm text-slate-600">
            <p>
              Bạn có chắc muốn xóa danh mục <strong>{deleteTarget.name}</strong>?
            </p>
            {(deleteTarget.dishCount || 0) > 0 && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                Danh mục này hiện có <strong>{deleteTarget.dishCount} món ăn</strong>. Hệ thống sẽ chặn xóa nếu còn món đang gắn với danh mục.
              </p>
            )}
          </div>
        )}
      </AdminModal>
    </div>
  );
}
