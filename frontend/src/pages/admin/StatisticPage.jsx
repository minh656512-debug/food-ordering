import React, { useCallback, useEffect, useRef, useState } from 'react';
import { adminApi, resolveAdminDateRange } from '../../api/adminApi';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { useToast } from '../../hooks/useToast';
import { formatMoney } from '../../utils/formatMoney';
import { ORDER_STATUS_META, PAYMENT_STATUS_META, formatDateTime } from '../../utils/orderMeta';
import { AdminErrorBanner, AdminModal, AdminPageHeader } from '../../components/admin/AdminUi';
import StatisticFilterBar from '../../components/admin/statistics/StatisticFilterBar';
import StatisticKpiGrid from '../../components/admin/statistics/StatisticKpiGrid';
import StatisticChartsSection from '../../components/admin/statistics/StatisticChartsSection';
import StoreCommissionTable from '../../components/admin/statistics/StoreCommissionTable';
import OrderCommissionDetailSection from '../../components/admin/statistics/OrderCommissionDetailSection';
import TopStoresTable from '../../components/admin/statistics/TopStoresTable';
import RecentOrdersTable from '../../components/admin/statistics/RecentOrdersTable';
import RecentTransactionsTable from '../../components/admin/statistics/RecentTransactionsTable';

export default function StatisticPage() {
  const toast = useToast();

  const [preset, setPreset] = useState('7days');
  const [customRange, setCustomRange] = useState(() => resolveAdminDateRange('7days'));
  const [activeRange, setActiveRange] = useState(() => resolveAdminDateRange('7days'));
  const [groupBy, setGroupBy] = useState('day');

  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [fromMock, setFromMock] = useState(false);

  // State cho bảng Thống kê hoa hồng các cửa hàng
  const [storeCommissions, setStoreCommissions] = useState([]);
  const [storeCommPagination, setStoreCommPagination] = useState({ page: 1, totalPages: 1, total: 0, limit: 10 });
  const [storeCommSummary, setStoreCommSummary] = useState(null);
  const [storeCommSearch, setStoreCommSearch] = useState('');
  const [storeCommSort, setStoreCommSort] = useState('commission_desc');
  const [storeCommPage, setStoreCommPage] = useState(1);
  const [storeCommLoading, setStoreCommLoading] = useState(false);

  // State cho bảng Chi tiết hoa hồng từng đơn hàng
  const [selectedCommShop, setSelectedCommShop] = useState(null);
  const [orderCommissions, setOrderCommissions] = useState([]);
  const [orderCommPagination, setOrderCommPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [orderCommSummary, setOrderCommSummary] = useState(null);
  const [orderCommSearch, setOrderCommSearch] = useState('');
  const [orderCommStatus, setOrderCommStatus] = useState('');
  const [onlyEligibleOrders, setOnlyEligibleOrders] = useState(false);
  const [orderCommPage, setOrderCommPage] = useState(1);
  const [orderCommLoading, setOrderCommLoading] = useState(false);
  const [inspectingOrder, setInspectingOrder] = useState(null);

  // State riêng cho 3 bảng dữ liệu vận hành (lọc, tìm kiếm, sắp xếp, phân trang)
  const [topStores, setTopStores] = useState([]);
  const [storeSearch, setStoreSearch] = useState('');
  const [storeSort, setStoreSort] = useState('revenue_desc');
  const [storesLoading, setStoresLoading] = useState(false);

  const [recentOrders, setRecentOrders] = useState([]);
  const [ordersPagination, setOrdersPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatus, setOrderStatus] = useState('');
  const [orderPage, setOrderPage] = useState(1);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const [transactions, setTransactions] = useState([]);
  const [txPagination, setTxPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [txStatus, setTxStatus] = useState('');
  const [txPage, setTxPage] = useState(1);
  const [txLoading, setTxLoading] = useState(false);
  const [realtimeTick, setRealtimeTick] = useState(0);
  const lastRealtimeTickRef = useRef(0);

  const loadMainStats = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const res = await adminApi.getSystemStatistics({
        groupBy,
        startDate: activeRange.startDate,
        endDate: activeRange.endDate,
        preset,
      });
      const data = res?.data || null;
      setStats(data);
      setFromMock(!!res?.fromMock);

      if (data) {
        setStoreCommissions(data.storeCommissions || []);
        setStoreCommSummary(data.commission || null);
        setTopStores(data.topShops || []);
        setRecentOrders(data.recentOrders || []);
        setOrdersPagination(
          data.recentOrdersPagination || {
            page: 1,
            totalPages: 1,
            total: (data.recentOrders || []).length,
          }
        );
        setTransactions(data.recentTransactions || []);
        setTxPagination(
          data.recentTransactionsPagination || {
            page: 1,
            totalPages: 1,
            total: (data.recentTransactions || []).length,
          }
        );
      }
    } catch (e) {
      if (!silent) {
        setError(e?.message || 'Không thể tải dữ liệu thống kê hệ thống.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [groupBy, activeRange.startDate, activeRange.endDate, preset]);

  useEffect(() => {
    loadMainStats();
  }, [loadMainStats]);

  useRealtimeRefresh(
    ['orders', 'payments', 'refunds', 'shops', 'sellers', 'accounts', 'statistics'],
    () => {
      loadMainStats({ silent: true });
      setRealtimeTick((t) => {
        const next = t + 1;
        lastRealtimeTickRef.current = next;
        return next;
      });
    }
  );

  // Tải riêng bảng Thống kê hoa hồng các cửa hàng
  useEffect(() => {
    let active = true;
    const isRealtime = realtimeTick > 0 && lastRealtimeTickRef.current === realtimeTick;
    const timer = setTimeout(async () => {
      if (!isRealtime) setStoreCommLoading(true);
      try {
        const res = await adminApi.getAdminStoreCommissions({
          startDate: activeRange.startDate,
          endDate: activeRange.endDate,
          search: storeCommSearch || undefined,
          sort: storeCommSort,
          page: storeCommPage,
          limit: 10,
        });
        if (active && res?.data) {
          setStoreCommissions(res.data.items || []);
          setStoreCommSummary(res.data.summary || null);
          setStoreCommPagination(
            res.data.pagination || { page: storeCommPage, totalPages: 1, total: 0, limit: 10 }
          );
        }
      } catch {
        // Giữ dữ liệu hiện có
      } finally {
        if (active) setStoreCommLoading(false);
      }
    }, 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [activeRange.startDate, activeRange.endDate, storeCommSearch, storeCommSort, storeCommPage, realtimeTick]);

  // Tải riêng bảng Chi tiết hoa hồng từng đơn hàng
  useEffect(() => {
    let active = true;
    const isRealtime = realtimeTick > 0 && lastRealtimeTickRef.current === realtimeTick;
    const timer = setTimeout(async () => {
      if (!isRealtime) setOrderCommLoading(true);
      try {
        const res = await adminApi.getAdminOrderCommissions({
          startDate: activeRange.startDate,
          endDate: activeRange.endDate,
          shopId: selectedCommShop?.shopId || undefined,
          search: orderCommSearch || undefined,
          status: orderCommStatus || undefined,
          onlyEligible: onlyEligibleOrders ? true : undefined,
          page: orderCommPage,
          limit: 10,
        });
        if (active && res?.data) {
          setOrderCommissions(res.data.items || []);
          setOrderCommSummary(res.data.summary || null);
          setOrderCommPagination(
            res.data.pagination || { page: orderCommPage, totalPages: 1, total: 0 }
          );
        }
      } catch {
        // Giữ dữ liệu hiện có
      } finally {
        if (active) setOrderCommLoading(false);
      }
    }, 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    activeRange.startDate,
    activeRange.endDate,
    selectedCommShop?.shopId,
    orderCommSearch,
    orderCommStatus,
    onlyEligibleOrders,
    orderCommPage,
    realtimeTick,
  ]);

  // Tải riêng Top cửa hàng khi tìm kiếm / đổi sắp xếp
  useEffect(() => {
    let active = true;
    const isRealtime = realtimeTick > 0 && lastRealtimeTickRef.current === realtimeTick;
    const timer = setTimeout(async () => {
      if (!isRealtime) setStoresLoading(true);
      try {
        const res = await adminApi.getAdminTopStores({
          startDate: activeRange.startDate,
          endDate: activeRange.endDate,
          search: storeSearch || undefined,
          sort: storeSort,
          limit: 20,
        });
        if (active) setTopStores(res?.data?.items || []);
      } catch {
        // Giữ dữ liệu hiện có nếu lỗi nhẹ ở bảng con
      } finally {
        if (active) setStoresLoading(false);
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [activeRange.startDate, activeRange.endDate, storeSearch, storeSort, realtimeTick]);

  // Tải riêng Đơn hàng gần đây khi tìm kiếm / lọc trạng thái / chuyển trang
  useEffect(() => {
    let active = true;
    const isRealtime = realtimeTick > 0 && lastRealtimeTickRef.current === realtimeTick;
    const timer = setTimeout(async () => {
      if (!isRealtime) setOrdersLoading(true);
      try {
        const res = await adminApi.getAdminRecentOrders({
          startDate: activeRange.startDate,
          endDate: activeRange.endDate,
          search: orderSearch || undefined,
          status: orderStatus || undefined,
          page: orderPage,
          limit: 8,
        });
        if (active) {
          setRecentOrders(res?.data?.items || []);
          setOrdersPagination(
            res?.data?.pagination || { page: orderPage, totalPages: 1, total: 0 }
          );
        }
      } catch {
        // Giữ nguyên dữ liệu hiện có
      } finally {
        if (active) setOrdersLoading(false);
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [activeRange.startDate, activeRange.endDate, orderSearch, orderStatus, orderPage, realtimeTick]);

  // Tải riêng Giao dịch thanh toán khi lọc trạng thái / chuyển trang
  useEffect(() => {
    let active = true;
    const isRealtime = realtimeTick > 0 && lastRealtimeTickRef.current === realtimeTick;
    const fetchTx = async () => {
      if (!isRealtime) setTxLoading(true);
      try {
        const res = await adminApi.getAdminPayments({
          startDate: activeRange.startDate,
          endDate: activeRange.endDate,
          status: txStatus || undefined,
          page: txPage,
          limit: 8,
        });
        if (active) {
          setTransactions(res?.data?.items || []);
          setTxPagination(
            res?.data?.pagination || { page: txPage, totalPages: 1, total: 0 }
          );
        }
      } catch {
        // Giữ nguyên dữ liệu hiện có
      } finally {
        if (active) setTxLoading(false);
      }
    };
    fetchTx();
    return () => {
      active = false;
    };
  }, [activeRange.startDate, activeRange.endDate, txStatus, txPage, realtimeTick]);

  const handleSelectPreset = (nextPreset) => {
    setPreset(nextPreset);
    setOrderPage(1);
    setTxPage(1);
    setStoreCommPage(1);
    setOrderCommPage(1);
    if (nextPreset !== 'custom') {
      const next = resolveAdminDateRange(nextPreset);
      setCustomRange(next);
      setActiveRange(next);
    }
  };

  const handleApplyFilter = () => {
    if (preset === 'custom') {
      if (customRange.startDate && customRange.endDate && customRange.startDate > customRange.endDate) {
        toast?.error('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc');
        return;
      }
      setOrderPage(1);
      setTxPage(1);
      setStoreCommPage(1);
      setOrderCommPage(1);
      setActiveRange({ ...customRange });
      return;
    }
    loadMainStats();
  };

  const handleInspectRecentOrder = async (ord) => {
    if (!ord?.id) return;
    try {
      const res = await adminApi.getAdminOrderCommissions({
        startDate: activeRange.startDate,
        endDate: activeRange.endDate,
        orderId: ord.id,
        limit: 1,
      });
      const detail = res?.data?.items?.[0];
      if (detail) {
        setInspectingOrder(detail);
        return;
      }
    } catch {
      // Fallback tìm trong danh sách hiện có
    }
    const existing = orderCommissions.find((x) => Number(x.id) === Number(ord.id));
    if (existing) setInspectingOrder(existing);
  };

  const handleExportExcel = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const { blob, fileName } = await adminApi.exportSystemStatisticsExcel({
        startDate: activeRange.startDate,
        endDate: activeRange.endDate,
        preset,
      });

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', fileName);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      toast?.success('Xuất báo cáo Excel thành công');
    } catch (e) {
      toast?.error(e?.message || 'Xuất báo cáo Excel thất bại. Vui lòng thử lại.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Thống kê hệ thống"
        subtitle="Tổng quan doanh thu món ăn, hoa hồng sàn 3%, doanh thu cửa hàng và giao dịch toàn hệ thống foodOrder VN."
        fromMock={fromMock}
        loading={loading}
      />

      <StatisticFilterBar
        preset={preset}
        onSelectPreset={handleSelectPreset}
        customRange={customRange}
        onChangeCustomRange={setCustomRange}
        onApply={handleApplyFilter}
        onRefresh={loadMainStats}
        onExportExcel={handleExportExcel}
        loading={loading}
        exporting={exporting}
        appliedRange={stats?.range || { from: activeRange.startDate, to: activeRange.endDate }}
      />

      <AdminErrorBanner error={error} onRetry={loadMainStats} />

      {/* 6 thẻ Hoa hồng 3% + 6 thẻ Vận hành hệ thống */}
      <StatisticKpiGrid stats={stats} loading={loading} />

      {/* Biểu đồ doanh thu & hoa hồng + 4 biểu đồ phân tích */}
      <StatisticChartsSection
        stats={stats}
        groupBy={groupBy}
        onChangeGroupBy={setGroupBy}
        loading={loading}
      />

      {/* Bảng Thống kê hoa hồng các cửa hàng */}
      <StoreCommissionTable
        stores={storeCommissions}
        pagination={storeCommPagination}
        summary={storeCommSummary || stats?.commission}
        loading={storeCommLoading || (loading && !stats)}
        search={storeCommSearch}
        onSearchChange={(val) => {
          setStoreCommSearch(val);
          setStoreCommPage(1);
        }}
        sort={storeCommSort}
        onSortChange={(val) => {
          setStoreCommSort(val);
          setStoreCommPage(1);
        }}
        onPageChange={setStoreCommPage}
        selectedShopId={selectedCommShop?.shopId || null}
        onSelectShop={(shop) => {
          setSelectedCommShop(shop);
          setOrderCommPage(1);
        }}
      />

      {/* Bảng Chi tiết hoa hồng từng đơn hàng */}
      <OrderCommissionDetailSection
        orders={orderCommissions}
        pagination={orderCommPagination}
        summary={orderCommSummary || stats?.commission}
        loading={orderCommLoading || (loading && !stats)}
        selectedShop={selectedCommShop}
        onClearShopFilter={() => {
          setSelectedCommShop(null);
          setOrderCommPage(1);
        }}
        search={orderCommSearch}
        onSearchChange={(val) => {
          setOrderCommSearch(val);
          setOrderCommPage(1);
        }}
        status={orderCommStatus}
        onStatusChange={(val) => {
          setOrderCommStatus(val);
          setOrderCommPage(1);
        }}
        onlyEligible={onlyEligibleOrders}
        onToggleEligible={(val) => {
          setOnlyEligibleOrders(val);
          setOrderCommPage(1);
        }}
        onPageChange={setOrderCommPage}
        onInspectOrder={(ord) => setInspectingOrder(ord)}
      />

      {/* Bảng Top cửa hàng doanh thu cao nhất */}
      <TopStoresTable
        stores={topStores}
        loading={storesLoading || (loading && !stats)}
        search={storeSearch}
        onSearchChange={setStoreSearch}
        sort={storeSort}
        onSortChange={setStoreSort}
      />

      {/* Bảng Đơn hàng gần đây */}
      <RecentOrdersTable
        orders={recentOrders}
        pagination={ordersPagination}
        loading={ordersLoading || (loading && !stats)}
        search={orderSearch}
        onSearchChange={(val) => {
          setOrderSearch(val);
          setOrderPage(1);
        }}
        status={orderStatus}
        onStatusChange={(val) => {
          setOrderStatus(val);
          setOrderPage(1);
        }}
        onPageChange={setOrderPage}
        onInspectOrder={handleInspectRecentOrder}
      />

      {/* Bảng Giao dịch thanh toán */}
      <RecentTransactionsTable
        transactions={transactions}
        pagination={txPagination}
        loading={txLoading || (loading && !stats)}
        status={txStatus}
        onStatusChange={(val) => {
          setTxStatus(val);
          setTxPage(1);
        }}
        onPageChange={setTxPage}
      />

      {/* Modal chi tiết hoa hồng đơn hàng */}
      <AdminModal
        open={!!inspectingOrder}
        title={inspectingOrder ? `Chi tiết hoa hồng đơn hàng #${inspectingOrder.id}` : 'Chi tiết hoa hồng'}
        subtitle={
          inspectingOrder
            ? `${inspectingOrder.shopName || '—'} · Đặt lúc ${formatDateTime(inspectingOrder.createdAt)}`
            : ''
        }
        onClose={() => setInspectingOrder(null)}
        footer={
          <button
            type="button"
            onClick={() => setInspectingOrder(null)}
            className="rounded-xl bg-[#0878DF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0868C5] cursor-pointer"
          >
            Đóng
          </button>
        }
      >
        {inspectingOrder && (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#EAF6FF]/60 p-3">
                <div className="text-xs text-slate-500">Giá trị món ăn</div>
                <div className="mt-1 font-bold text-slate-900 tabular-nums">
                  {formatMoney(inspectingOrder.foodSubtotal ?? 0)}
                </div>
              </div>
              <div className="rounded-xl bg-[#EAF6FF]/60 p-3">
                <div className="text-xs text-slate-500">Doanh thu tính hoa hồng</div>
                <div className="mt-1 font-bold text-slate-900 tabular-nums">
                  {formatMoney(inspectingOrder.commissionableRevenue ?? 0)}
                </div>
              </div>
              <div className="rounded-xl bg-amber-50/70 p-3">
                <div className="text-xs text-slate-500">Giảm giá cửa hàng tài trợ</div>
                <div className="mt-1 font-semibold text-amber-800 tabular-nums">
                  {formatMoney(inspectingOrder.storeDiscountAmount ?? 0)}
                </div>
              </div>
              <div className="rounded-xl bg-sky-50/70 p-3">
                <div className="text-xs text-slate-500">Giảm giá sàn tài trợ</div>
                <div className="mt-1 font-semibold text-[#0878DF] tabular-nums">
                  {formatMoney(inspectingOrder.platformDiscountAmount ?? 0)}
                </div>
              </div>
              <div className="rounded-xl bg-[#EAF6FF] p-3 border border-sky-200">
                <div className="text-xs text-slate-600">
                  Hoa hồng sàn ({Number(inspectingOrder.commissionRate ?? 3)}%)
                </div>
                <div className="mt-1 text-base font-extrabold text-[#0878DF] tabular-nums">
                  {formatMoney(inspectingOrder.platformCommission ?? 0)}
                </div>
              </div>
              <div className="rounded-xl bg-emerald-50 p-3 border border-emerald-200">
                <div className="text-xs text-slate-600">Doanh thu cửa hàng được hưởng</div>
                <div className="mt-1 text-base font-extrabold text-emerald-700 tabular-nums">
                  {formatMoney(inspectingOrder.storeNetEarnings ?? 0)}
                </div>
              </div>
            </div>
            {Number(inspectingOrder.refundedAmount || 0) > 0 && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Tiền đã hoàn trả xác minh:{' '}
                  <strong className="tabular-nums">-{formatMoney(inspectingOrder.refundedAmount)}</strong>
                </span>
                <span>
                  Giá trị món ăn sau hoàn:{' '}
                  <strong className="tabular-nums">
                    {formatMoney(
                      inspectingOrder.netFoodSubtotal ??
                        Math.max(0, (inspectingOrder.foodSubtotal ?? 0) - inspectingOrder.refundedAmount)
                    )}
                  </strong>
                </span>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4EFF8] px-3 py-2 text-xs">
              <span>
                Thanh toán:{' '}
                <strong>
                  {PAYMENT_STATUS_META[inspectingOrder.paymentStatus]?.label ||
                    inspectingOrder.paymentStatus}
                </strong>
              </span>
              <span>
                Đơn hàng:{' '}
                <strong>
                  {ORDER_STATUS_META[inspectingOrder.status]?.label || inspectingOrder.status}
                </strong>
              </span>
            </div>
          </div>
        )}
      </AdminModal>
    </div>
  );
}
