import ExcelJS from "exceljs";
import { ORDER_STATUS } from "../../common/constants/orderStatus.js";
import { PAYMENT_METHOD, PAYMENT_STATUS } from "../../common/constants/paymentStatus.js";
import { getPaymentRefunds, isConfirmedRefund } from "./refund.rules.js";

const ORDER_STATUS_LABELS = Object.freeze({
    [ORDER_STATUS.PENDING]: "Chờ xác nhận",
    [ORDER_STATUS.CONFIRMED]: "Đã xác nhận",
    [ORDER_STATUS.PREPARING]: "Đang chuẩn bị",
    [ORDER_STATUS.DELIVERING]: "Đang giao",
    [ORDER_STATUS.COMPLETED]: "Hoàn tất",
    [ORDER_STATUS.CANCELLED]: "Đã hủy",
    [ORDER_STATUS.REJECTED]: "Đã từ chối"
});

const PAYMENT_STATUS_LABELS = Object.freeze({
    [PAYMENT_STATUS.PAID]: "Đã thanh toán",
    [PAYMENT_STATUS.UNPAID]: "Chưa thanh toán",
    [PAYMENT_STATUS.FAILED]: "Thanh toán thất bại",
    [PAYMENT_STATUS.REFUNDED]: "Đã hoàn tiền"
});

const PAYMENT_METHOD_LABELS = Object.freeze({
    [PAYMENT_METHOD.COD]: "Tiền mặt (COD)",
    [PAYMENT_METHOD.MOMO]: "Ví MoMo",
    [PAYMENT_METHOD.VNPAY]: "VNPay",
    [PAYMENT_METHOD.SEPAY]: "SePay / Chuyển khoản",
    [PAYMENT_METHOD.VIETQR]: "VietQR",
    [PAYMENT_METHOD.MOCK]: "Thanh toán thử (Mock)"
});

const CURRENCY_FORMAT = '#,##0" đ"';
const INTEGER_FORMAT = "#,##0";
const PERCENT_FORMAT = "0.0%";

const HEADER_FILL = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0878DF" }
};
const SUBHEADER_FILL = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFEAF6FF" }
};
const ZEBRA_FILL = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFF4FAFF" }
};
const TOTAL_FILL = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFE0F2FE" }
};
const BORDER_STYLE = {
    top: { style: "thin", color: { argb: "FFCBD5E1" } },
    left: { style: "thin", color: { argb: "FFCBD5E1" } },
    bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
    right: { style: "thin", color: { argb: "FFCBD5E1" } }
};

export const slugifyShopNameForFile = (name) => {
    const cleaned = String(name || "")
        .replace(/đ/g, "d")
        .replace(/Đ/g, "D")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z0-9\s]/g, " ")
        .trim();

    if (!cleaned) return "CuaHang";

    return cleaned
        .split(/\s+/)
        .filter(Boolean)
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
        .join("");
};

const formatIsoToViDate = (iso) => {
    const parts = String(iso || "").split("-");
    return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : String(iso || "");
};

const formatDateTimeVi = (value) => {
    if (!value) return "";
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
    }).format(date);
};

const formatPeriodLabel = (range, preset) => {
    const fromText = formatIsoToViDate(range?.from);
    const toText = formatIsoToViDate(range?.to);
    if (preset === "today") return `Hôm nay (${toText || fromText})`;
    if (preset === "7days") return `7 ngày qua (${fromText} - ${toText})`;
    if (preset === "month") return `Tháng này (${fromText} - ${toText})`;
    if (fromText && toText && fromText === toText) return `Ngày ${fromText}`;
    if (fromText && toText) return `Từ ${fromText} đến ${toText}`;
    return "Toàn bộ thời gian";
};

export const buildExportFileName = ({ shopName, range, preset, exportedAt = new Date() }) => {
    const slug = slugifyShopNameForFile(shopName);
    const fallbackDate = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Ho_Chi_Minh"
    }).format(exportedAt);
    const from = range?.from || fallbackDate;
    const to = range?.to || fallbackDate;

    if ((!preset || preset === "custom") && range?.from && range?.to && range.from !== range.to) {
        return `ThongKeDoanhThu_${slug}_${from}_${to}.xlsx`;
    }
    return `ThongKeDoanhThu_${slug}_${to}.xlsx`;
};

const styleTableHeaderRow = (row) => {
    row.height = 24;
    row.eachCell((cell) => {
        cell.fill = HEADER_FILL;
        cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
        cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
        cell.border = BORDER_STYLE;
    });
};

const applyDataCellBorder = (row, isZebra = false) => {
    row.height = 21;
    row.eachCell((cell) => {
        if (isZebra) cell.fill = ZEBRA_FILL;
        cell.border = BORDER_STYLE;
        if (!cell.alignment) {
            cell.alignment = { vertical: "middle" };
        } else {
            cell.alignment = { ...cell.alignment, vertical: "middle" };
        }
    });
};

const applyTotalRowStyle = (row) => {
    row.height = 23;
    row.eachCell((cell) => {
        cell.fill = TOTAL_FILL;
        cell.font = { bold: true, color: { argb: "FF0F172A" }, size: 11 };
        cell.border = BORDER_STYLE;
    });
};

const autoFitColumns = (sheet, minWidth = 12, maxWidth = 42) => {
    sheet.columns.forEach((column) => {
        let maxLen = minWidth;
        column.eachCell({ includeEmpty: true }, (cell) => {
            const raw = cell.value;
            const text =
                raw && typeof raw === "object" && raw.richText
                    ? raw.richText.map((r) => r.text).join("")
                    : String(raw ?? "");
            maxLen = Math.max(maxLen, text.length + 3);
        });
        column.width = Math.min(maxWidth, maxLen);
    });
};

export const buildRevenueExcelWorkbook = async (report, { preset, exportedAt = new Date() } = {}) => {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "foodOrder VN";
    workbook.created = exportedAt;

    const shopName = report.shopName || "Cửa hàng của bạn";
    const summary = report.summary || {
        totalRevenue: 0,
        totalOrders: 0,
        averageOrderValue: 0,
        totalAllOrders: 0,
        cancelledOrders: 0,
        cancelRate: 0
    };
    const periodLabel = formatPeriodLabel(report.range, preset);
    const exportedAtText = formatDateTimeVi(exportedAt);

    // -----------------------------------------------------------------
    // Sheet 1: Tổng quan doanh thu
    // -----------------------------------------------------------------
    const overviewSheet = workbook.addWorksheet("Tổng quan doanh thu", {
        views: [{ showGridLines: true }]
    });

    overviewSheet.mergeCells("A1:C1");
    const titleCell = overviewSheet.getCell("A1");
    titleCell.value = "BÁO CÁO TỔNG QUAN DOANH THU CỬA HÀNG";
    titleCell.font = { bold: true, size: 14, color: { argb: "FF0868C5" } };
    titleCell.alignment = { vertical: "middle", horizontal: "left" };
    overviewSheet.getRow(1).height = 28;

    const metaRows = [
        ["Tên cửa hàng", shopName],
        ["Thời gian thống kê", periodLabel],
        ["Ngày xuất báo cáo", exportedAtText]
    ];
    metaRows.forEach(([label, val], idx) => {
        const row = overviewSheet.addRow([label, val, ""]);
        row.height = 20;
        row.getCell(1).font = { bold: true, color: { argb: "FF334155" } };
        row.getCell(1).fill = SUBHEADER_FILL;
        row.getCell(2).font = { bold: idx === 0, color: { argb: "FF0F172A" } };
        row.getCell(1).border = BORDER_STYLE;
        row.getCell(2).border = BORDER_STYLE;
        row.getCell(3).border = BORDER_STYLE;
    });

    overviewSheet.addRow([]);

    const overviewHeader = overviewSheet.addRow(["Chỉ số thống kê", "Giá trị", "Ghi chú"]);
    styleTableHeaderRow(overviewHeader);

    const kpiRows = [
        {
            label: "Doanh thu thuần",
            value: Number(summary.totalRevenue || 0),
            numFmt: CURRENCY_FORMAT,
            note: "Đã trừ voucher cửa hàng & hoa hồng sàn 3%"
        },
        {
            label: "Tổng đơn thành công",
            value: Number(summary.totalOrders || 0),
            numFmt: INTEGER_FORMAT,
            note: "Đơn đã giao và thu tiền thành công"
        },
        {
            label: "Giá trị đơn trung bình",
            value: Number(summary.averageOrderValue || 0),
            numFmt: CURRENCY_FORMAT,
            note: "Doanh thu thuần / số đơn thành công"
        },
        {
            label: "Tỷ lệ hủy đơn",
            value: Number(summary.cancelRate || 0) / 100,
            numFmt: PERCENT_FORMAT,
            note: `${summary.cancelledOrders || 0}/${summary.totalAllOrders || 0} đơn bị hủy hoặc từ chối`
        },
        ...(summary.grossFoodRevenue !== undefined
            ? [
                  {
                      label: "Doanh thu món ăn",
                      value: Number(summary.grossFoodRevenue || 0),
                      numFmt: CURRENCY_FORMAT,
                      note: "Tổng giá trị món ăn sau hoàn tiền đã xác minh"
                  },
                  {
                      label: "Giảm giá cửa hàng tài trợ",
                      value: Number(summary.storeDiscountCost || 0),
                      numFmt: CURRENCY_FORMAT,
                      note: "Chi phí voucher do cửa hàng tự tài trợ"
                  },
                  {
                      label: `Hoa hồng sàn (${Number(summary.commissionRate ?? 3)}%)`,
                      value: Number(summary.platformCommission || 0),
                      numFmt: CURRENCY_FORMAT,
                      note: "Phí hoa hồng sàn FoodOrder VN được hưởng"
                  },
                  ...(Number(summary.refundedAmount || 0) > 0
                      ? [
                            {
                                label: "Tiền đã hoàn trả cho khách",
                                value: Number(summary.refundedAmount),
                                numFmt: CURRENCY_FORMAT,
                                note: `${summary.refundCount || 0} giao dịch hoàn tiền đã xác minh (hoa hồng điều chỉnh: ${Number(summary.commissionAdjusted || 0).toLocaleString("vi-VN")} đ)`
                            }
                        ]
                      : [])
              ]
            : [])
    ];

    kpiRows.forEach((item, idx) => {
        const row = overviewSheet.addRow([item.label, item.value, item.note]);
        row.getCell(1).font = { bold: true, color: { argb: "FF1E293B" } };
        row.getCell(2).numFmt = item.numFmt;
        row.getCell(2).font = { bold: true, color: { argb: "FF0878DF" } };
        row.getCell(2).alignment = { horizontal: "right" };
        row.getCell(3).font = { color: { argb: "FF64748B" } };
        applyDataCellBorder(row, idx % 2 === 1);
    });

    overviewSheet.getColumn(1).width = 28;
    overviewSheet.getColumn(2).width = 24;
    overviewSheet.getColumn(3).width = 44;

    // -----------------------------------------------------------------
    // Sheet 2: Chi tiết đơn hàng
    // -----------------------------------------------------------------
    const ordersSheet = workbook.addWorksheet("Chi tiết đơn hàng", {
        views: [{ state: "frozen", ySplit: 1 }]
    });

    const ordersHeader = ordersSheet.addRow([
        "STT",
        "Mã đơn hàng",
        "Ngày đặt hàng",
        "Tên khách hàng",
        "Tổng tiền món ăn",
        "Giảm giá",
        "Phí giao hàng",
        "Hoa hồng sàn (3%)",
        "Doanh thu thuần",
        "Phương thức thanh toán",
        "Trạng thái thanh toán",
        "Trạng thái đơn hàng"
    ]);
    styleTableHeaderRow(ordersHeader);

    const orders = report.orders || [];
    let sumSubtotal = 0;
    let sumDiscount = 0;
    let sumShipping = 0;
    let sumCommission = 0;
    let sumNetRevenue = 0;

    orders.forEach((order, idx) => {
        const subtotal = (order.items || []).reduce(
            (acc, item) => acc + Number(item.price || 0) * Number(item.quantity || 0),
            0
        );
        const orderTotal = Number(order.totalAmount || 0);
        const hasStoreDiscountField =
            order.storeDiscountAmount !== undefined && order.storeDiscountAmount !== null;
        const discount = hasStoreDiscountField
            ? Number(order.storeDiscountAmount || 0)
            : Math.max(0, subtotal - orderTotal - Number(order.platformDiscountAmount || 0) + Number(order.shippingFee || 0));
        const shippingFee = Number(order.shippingFee || 0);
        const serviceFee = Number(order.serviceFee || 0);

        const payments = order.payments || [];
        const latestPayment = payments[0] || null;
        const hasPaidPayment = payments.some((p) => p.status === PAYMENT_STATUS.PAID);
        const hasFullRefund = payments.some((p) => p.status === PAYMENT_STATUS.REFUNDED);
        const confirmedRefunds = payments.flatMap(getPaymentRefunds).filter(isConfirmedRefund);
        const confirmedRefundBase = confirmedRefunds.reduce(
            (s, r) => s + Number(r.commissionableRefundBase || r.refundFoodAmount || r.approvedAmount || r.amount || 0),
            0
        );
        const isRevenueOrder =
            order.status === ORDER_STATUS.COMPLETED && hasPaidPayment && !hasFullRefund;
        const commissionable = Math.max(0, subtotal - discount - confirmedRefundBase);
        const commissionRate =
            order.commissionRate !== undefined && order.commissionRate !== null
                ? Number(order.commissionRate)
                : 3;
        const platformCommission = isRevenueOrder
            ? Math.round((commissionable * commissionRate) / 100)
            : 0;
        const netRevenue = isRevenueOrder
            ? Math.max(0, commissionable - platformCommission - serviceFee)
            : 0;

        sumSubtotal += subtotal;
        sumDiscount += discount;
        sumShipping += shippingFee;
        sumCommission += platformCommission;
        sumNetRevenue += netRevenue;

        const paymentStatusLabel =
            latestPayment?.status === PAYMENT_STATUS.PAID && confirmedRefunds.length > 0
                ? "Đã thanh toán (Hoàn 1 phần)"
                : PAYMENT_STATUS_LABELS[latestPayment?.status] || latestPayment?.status || "Chưa thanh toán";

        const row = ordersSheet.addRow([
            idx + 1,
            `#${order.id}`,
            formatDateTimeVi(order.createdAt),
            order.customer?.fullName || order.receiverName || "Khách lẻ",
            subtotal,
            discount,
            shippingFee,
            platformCommission,
            netRevenue,
            PAYMENT_METHOD_LABELS[latestPayment?.method] || latestPayment?.method || "Chưa xác định",
            paymentStatusLabel,
            ORDER_STATUS_LABELS[order.status] || order.status
        ]);

        row.getCell(1).alignment = { horizontal: "center" };
        row.getCell(2).alignment = { horizontal: "center" };
        row.getCell(3).alignment = { horizontal: "center" };
        [5, 6, 7, 8, 9].forEach((colIdx) => {
            row.getCell(colIdx).numFmt = CURRENCY_FORMAT;
            row.getCell(colIdx).alignment = { horizontal: "right" };
        });
        row.getCell(9).font = {
            bold: netRevenue > 0,
            color: { argb: netRevenue > 0 ? "FF0878DF" : "FF64748B" }
        };
        applyDataCellBorder(row, idx % 2 === 1);
    });

    const ordersTotalRow = ordersSheet.addRow([
        "",
        "Tổng cộng",
        `${orders.length} đơn`,
        "",
        sumSubtotal,
        sumDiscount,
        sumShipping,
        sumCommission,
        sumNetRevenue,
        "",
        "",
        ""
    ]);
    [5, 6, 7, 8, 9].forEach((colIdx) => {
        ordersTotalRow.getCell(colIdx).numFmt = CURRENCY_FORMAT;
        ordersTotalRow.getCell(colIdx).alignment = { horizontal: "right" };
    });
    ordersTotalRow.getCell(2).alignment = { horizontal: "center" };
    ordersTotalRow.getCell(3).alignment = { horizontal: "center" };
    applyTotalRowStyle(ordersTotalRow);
    autoFitColumns(ordersSheet, 12, 34);
    ordersSheet.getColumn(1).width = 8;

    // -----------------------------------------------------------------
    // Sheet 3: Doanh thu theo ngày
    // -----------------------------------------------------------------
    const dailySheet = workbook.addWorksheet("Doanh thu theo ngày", {
        views: [{ state: "frozen", ySplit: 1 }]
    });

    const dailyHeader = dailySheet.addRow([
        "Ngày",
        "Số đơn hàng",
        "Số đơn thành công",
        "Số đơn hủy",
        "Doanh thu thuần",
        "Giá trị đơn trung bình"
    ]);
    styleTableHeaderRow(dailyHeader);

    const dailyRows = report.dailyBreakdown || [];
    let sumDailyOrders = 0;
    let sumDailySuccess = 0;
    let sumDailyCancel = 0;
    let sumDailyRevenue = 0;

    dailyRows.forEach((day, idx) => {
        sumDailyOrders += day.totalOrders;
        sumDailySuccess += day.successfulOrders;
        sumDailyCancel += day.cancelledOrders;
        sumDailyRevenue += day.revenue;

        const row = dailySheet.addRow([
            formatIsoToViDate(day.period),
            day.totalOrders,
            day.successfulOrders,
            day.cancelledOrders,
            day.revenue,
            day.averageOrderValue
        ]);

        row.getCell(1).alignment = { horizontal: "center" };
        [2, 3, 4].forEach((colIdx) => {
            row.getCell(colIdx).numFmt = INTEGER_FORMAT;
            row.getCell(colIdx).alignment = { horizontal: "right" };
        });
        [5, 6].forEach((colIdx) => {
            row.getCell(colIdx).numFmt = CURRENCY_FORMAT;
            row.getCell(colIdx).alignment = { horizontal: "right" };
        });
        applyDataCellBorder(row, idx % 2 === 1);
    });

    const dailyAvg = sumDailySuccess > 0 ? Math.round(sumDailyRevenue / sumDailySuccess) : 0;
    const dailyTotalRow = dailySheet.addRow([
        "Tổng cộng",
        sumDailyOrders,
        sumDailySuccess,
        sumDailyCancel,
        sumDailyRevenue,
        dailyAvg
    ]);
    dailyTotalRow.getCell(1).alignment = { horizontal: "center" };
    [2, 3, 4].forEach((colIdx) => {
        dailyTotalRow.getCell(colIdx).numFmt = INTEGER_FORMAT;
        dailyTotalRow.getCell(colIdx).alignment = { horizontal: "right" };
    });
    [5, 6].forEach((colIdx) => {
        dailyTotalRow.getCell(colIdx).numFmt = CURRENCY_FORMAT;
        dailyTotalRow.getCell(colIdx).alignment = { horizontal: "right" };
    });
    applyTotalRowStyle(dailyTotalRow);
    autoFitColumns(dailySheet, 16, 28);

    // -----------------------------------------------------------------
    // Sheet 4: Món bán chạy nhất
    // -----------------------------------------------------------------
    const dishesSheet = workbook.addWorksheet("Món bán chạy nhất", {
        views: [{ state: "frozen", ySplit: 1 }]
    });

    const dishesHeader = dishesSheet.addRow([
        "STT",
        "Tên món ăn",
        "Số lượng đã bán",
        "Doanh thu từ món ăn",
        "Giá bán trung bình"
    ]);
    styleTableHeaderRow(dishesHeader);

    const topDishes = report.topDishes || [];
    if (topDishes.length === 0) {
        const emptyRow = dishesSheet.addRow([
            "",
            "Chưa có món ăn nào hoàn tất bán trong khoảng thời gian này",
            0,
            0,
            0
        ]);
        emptyRow.getCell(3).numFmt = INTEGER_FORMAT;
        emptyRow.getCell(4).numFmt = CURRENCY_FORMAT;
        emptyRow.getCell(5).numFmt = CURRENCY_FORMAT;
        applyDataCellBorder(emptyRow, false);
    } else {
        let sumQty = 0;
        let sumDishRevenue = 0;

        topDishes.forEach((dish, idx) => {
            const qty = Number(dish.quantity || 0);
            const rev = Number(dish.revenue || 0);
            const avgPrice =
                dish.averagePrice !== undefined
                    ? Number(dish.averagePrice || 0)
                    : qty > 0
                      ? Math.round(rev / qty)
                      : 0;
            sumQty += qty;
            sumDishRevenue += rev;

            const row = dishesSheet.addRow([idx + 1, dish.name, qty, rev, avgPrice]);
            row.getCell(1).alignment = { horizontal: "center" };
            row.getCell(3).numFmt = INTEGER_FORMAT;
            row.getCell(3).alignment = { horizontal: "right" };
            row.getCell(4).numFmt = CURRENCY_FORMAT;
            row.getCell(4).alignment = { horizontal: "right" };
            row.getCell(5).numFmt = CURRENCY_FORMAT;
            row.getCell(5).alignment = { horizontal: "right" };
            applyDataCellBorder(row, idx % 2 === 1);
        });

        const totalAvgPrice = sumQty > 0 ? Math.round(sumDishRevenue / sumQty) : 0;
        const dishesTotalRow = dishesSheet.addRow([
            "",
            "Tổng cộng",
            sumQty,
            sumDishRevenue,
            totalAvgPrice
        ]);
        dishesTotalRow.getCell(3).numFmt = INTEGER_FORMAT;
        dishesTotalRow.getCell(3).alignment = { horizontal: "right" };
        dishesTotalRow.getCell(4).numFmt = CURRENCY_FORMAT;
        dishesTotalRow.getCell(4).alignment = { horizontal: "right" };
        dishesTotalRow.getCell(5).numFmt = CURRENCY_FORMAT;
        dishesTotalRow.getCell(5).alignment = { horizontal: "right" };
        applyTotalRowStyle(dishesTotalRow);
    }

    autoFitColumns(dishesSheet, 14, 44);
    dishesSheet.getColumn(1).width = 8;

    const buffer = await workbook.xlsx.writeBuffer();
    const fileName = buildExportFileName({
        shopName,
        range: report.range,
        preset,
        exportedAt
    });
    return { buffer: Buffer.from(buffer), fileName };
};
