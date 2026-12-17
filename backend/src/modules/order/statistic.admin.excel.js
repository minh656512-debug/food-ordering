import ExcelJS from "exceljs";
import { ORDER_STATUS } from "../../common/constants/orderStatus.js";
import { PAYMENT_STATUS } from "../../common/constants/paymentStatus.js";
import { SHOP_STATUS } from "../../common/constants/shopStatus.js";
import {
    aggregateCommissionAnalytics,
    DEFAULT_COMMISSION_RATE
} from "./statistic.commission.js";

const ORDER_STATUS_LABELS = Object.freeze({
    [ORDER_STATUS.PENDING]: "Chờ xác nhận",
    [ORDER_STATUS.CONFIRMED]: "Đã xác nhận",
    [ORDER_STATUS.PREPARING]: "Đang chuẩn bị",
    [ORDER_STATUS.DELIVERING]: "Đang giao",
    [ORDER_STATUS.COMPLETED]: "Hoàn thành",
    [ORDER_STATUS.CANCELLED]: "Đã hủy",
    [ORDER_STATUS.REJECTED]: "Bị từ chối"
});

const PAYMENT_STATUS_LABELS = Object.freeze({
    [PAYMENT_STATUS.PAID]: "Thành công",
    [PAYMENT_STATUS.UNPAID]: "Đang chờ",
    [PAYMENT_STATUS.FAILED]: "Thất bại",
    [PAYMENT_STATUS.REFUNDED]: "Đã hoàn tiền"
});

const SHOP_STATUS_LABELS = Object.freeze({
    [SHOP_STATUS.OPEN]: "Đang hoạt động",
    [SHOP_STATUS.CLOSED]: "Tạm đóng",
    [SHOP_STATUS.PENDING_APPROVAL]: "Chờ duyệt",
    [SHOP_STATUS.REJECTED]: "Đã từ chối",
    LOCKED: "Bị khóa"
});

const PRESET_LABELS = Object.freeze({
    today: "Hôm nay",
    yesterday: "Hôm qua",
    "7days": "7 ngày qua",
    "30days": "30 ngày qua",
    this_week: "Tuần này",
    this_month: "Tháng này",
    month: "Tháng này",
    last_month: "Tháng trước",
    this_quarter: "Quý này",
    this_year: "Năm nay",
    custom: "Tùy chỉnh"
});

const CURRENCY_FORMAT = '#,##0" đ"';
const INTEGER_FORMAT = "#,##0";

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

const formatRangeText = (range, preset) => {
    const fromText = formatIsoToViDate(range?.from);
    const toText = formatIsoToViDate(range?.to);
    const prefix = preset && PRESET_LABELS[preset] ? `${PRESET_LABELS[preset]} (` : "";
    const suffix = prefix ? ")" : "";
    if (fromText && toText) {
        return fromText === toText
            ? `${prefix}${fromText}${suffix}`
            : `${prefix}${fromText} - ${toText}${suffix}`;
    }
    return "Toàn hệ thống";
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

const applyDataCellStyle = (row, isZebra = false) => {
    row.height = 21;
    row.eachCell((cell) => {
        if (isZebra) cell.fill = ZEBRA_FILL;
        cell.border = BORDER_STYLE;
        cell.alignment = cell.alignment
            ? { ...cell.alignment, vertical: "middle" }
            : { vertical: "middle" };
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

export const buildAdminExportFileName = (range, preset, exportedAt = new Date()) => {
    const todayVi = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Ho_Chi_Minh"
    }).format(exportedAt);
    const from = range?.from || todayVi;
    const to = range?.to || todayVi;
    if ((!preset || preset === "custom") && range?.from && range?.to && range.from !== range.to) {
        return `BaoCaoHoaHongDoanhThu_FoodOrderVN_${from}_${to}.xlsx`;
    }
    return `BaoCaoHoaHongDoanhThu_FoodOrderVN_${to}.xlsx`;
};

export const buildAdminSystemExcelWorkbook = async (
    stats,
    { preset, exportedAt = new Date() } = {}
) => {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "foodOrder VN";
    workbook.created = exportedAt;

    const rangeText = formatRangeText(stats.range, preset);
    const exportedAtText = formatDateTimeVi(exportedAt);

    // Đảm bảo dữ liệu 4 sheet đồng bộ 100% từ cùng tập đơn hàng trong kỳ
    const fallbackAnalytics = aggregateCommissionAnalytics(stats.ordersForExport || [], {
        groupBy: "day"
    });
    const commission = stats.commission || fallbackAnalytics.overview;
    const storeCommissions = stats.storeCommissions || fallbackAnalytics.stores;
    const orderCommissions = stats.orderCommissions || fallbackAnalytics.orderRows;
    const dailyRows = stats.commissionDaily || fallbackAnalytics.dailyBreakdown;
    const revenue = stats.revenue || {};
    const totalRefunded = Number(
        commission.totalRefunded > 0 ? commission.totalRefunded : revenue.totalRefunded || 0
    );

    // -----------------------------------------------------------------
    // Sheet 1: Tổng quan doanh thu
    // -----------------------------------------------------------------
    const overviewSheet = workbook.addWorksheet("Tổng quan doanh thu", {
        views: [{ showGridLines: true }]
    });

    overviewSheet.mergeCells("A1:C1");
    const titleCell = overviewSheet.getCell("A1");
    titleCell.value = "BÁO CÁO DOANH THU VÀ HOA HỒNG SÀN FOODORDER VN (3%)";
    titleCell.font = { bold: true, size: 14, color: { argb: "FF0868C5" } };
    titleCell.alignment = { vertical: "middle", horizontal: "left" };
    overviewSheet.getRow(1).height = 28;

    [
        ["Tên hệ thống", "foodOrder VN"],
        ["Khoảng thời gian báo cáo", rangeText],
        ["Ngày xuất báo cáo", exportedAtText]
    ].forEach(([label, val], idx) => {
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

    const overviewHeader = overviewSheet.addRow(["Chỉ số doanh thu & hoa hồng", "Giá trị", "Ghi chú"]);
    styleTableHeaderRow(overviewHeader);
    overviewSheet.autoFilter = {
        from: { row: overviewHeader.number, column: 1 },
        to: { row: overviewHeader.number, column: 3 }
    };

    const rateLabel = `${Number(commission.commissionRate ?? DEFAULT_COMMISSION_RATE)}%`;
    const overviewItems = [
        [
            "Tổng doanh thu món ăn",
            Number(commission.totalFoodRevenue || 0),
            CURRENCY_FORMAT,
            "Tổng giá trị món ăn của các đơn đủ điều kiện tính hoa hồng"
        ],
        [
            "Tổng hoa hồng sàn",
            Number(commission.platformCommission || 0),
            CURRENCY_FORMAT,
            `Hoa hồng sàn FoodOrder VN được hưởng (${rateLabel} trên doanh thu tính hoa hồng)`
        ],
        [
            "Doanh thu cửa hàng được hưởng",
            Number(commission.storeNetEarnings || 0),
            CURRENCY_FORMAT,
            "Phần doanh thu còn lại của các cửa hàng sau khi trừ hoa hồng sàn"
        ],
        [
            "Tổng đơn hợp lệ",
            Number(commission.eligibleOrders || 0),
            INTEGER_FORMAT,
            "Đơn hoàn thành đã thanh toán thành công và không bị hoàn tiền"
        ],
        [
            "Tổng tiền hoàn trả",
            totalRefunded,
            CURRENCY_FORMAT,
            `${Number(commission.refundCount ?? revenue.refundCount ?? 0)} giao dịch hoàn trả trong kỳ`
        ],
        [
            "Tỷ lệ hoa hồng",
            rateLabel,
            "@",
            "Tỷ lệ hoa hồng mặc định của sàn FoodOrder VN"
        ],
        [
            "Doanh thu tính hoa hồng",
            Number(commission.commissionableRevenue || 0),
            CURRENCY_FORMAT,
            "Giá trị món ăn trừ khoản giảm giá do cửa hàng tài trợ (không gồm phí ship)"
        ],
        [
            "Giảm giá do cửa hàng tài trợ",
            Number(commission.storeDiscountAmount || 0),
            CURRENCY_FORMAT,
            "Khoản khuyến mãi do các cửa hàng tự tài trợ trên đơn hợp lệ"
        ],
        [
            "Giảm giá do sàn tài trợ",
            Number(commission.platformDiscountAmount || 0),
            CURRENCY_FORMAT,
            "Khoản trợ giá voucher sàn FoodOrder VN (không trừ vào doanh thu tính hoa hồng)"
        ]
    ];

    overviewItems.forEach(([label, val, numFmt, note], idx) => {
        const row = overviewSheet.addRow([label, val, note]);
        row.getCell(1).font = { bold: true, color: { argb: "FF1E293B" } };
        if (numFmt !== "@") {
            row.getCell(2).numFmt = numFmt;
        }
        row.getCell(2).font = { bold: true, color: { argb: "FF0878DF" } };
        row.getCell(2).alignment = { horizontal: "right" };
        row.getCell(3).font = { color: { argb: "FF64748B" } };
        applyDataCellStyle(row, idx % 2 === 1);
    });

    overviewSheet.getColumn(1).width = 30;
    overviewSheet.getColumn(2).width = 24;
    overviewSheet.getColumn(3).width = 56;

    // -----------------------------------------------------------------
    // Sheet 2: Hoa hồng theo cửa hàng
    // -----------------------------------------------------------------
    const storeSheet = workbook.addWorksheet("Hoa hồng theo cửa hàng", {
        views: [{ state: "frozen", ySplit: 1 }]
    });
    const storeHeader = storeSheet.addRow([
        "STT",
        "Tên cửa hàng",
        "Số đơn hợp lệ",
        "Doanh thu tính hoa hồng",
        "Tỷ lệ hoa hồng",
        "Hoa hồng sàn",
        "Doanh thu cửa hàng được hưởng",
        "Tiền hoàn trả",
        "Trạng thái"
    ]);
    styleTableHeaderRow(storeHeader);
    storeSheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1, column: 9 }
    };

    let sEligible = 0;
    let sCommissionable = 0;
    let sCommission = 0;
    let sStoreNet = 0;
    let sRefund = 0;

    if (storeCommissions.length === 0) {
        const emptyRow = storeSheet.addRow([
            "",
            "Chưa có dữ liệu hoa hồng cửa hàng trong khoảng thời gian này",
            0,
            0,
            rateLabel,
            0,
            0,
            0,
            "—"
        ]);
        [4, 6, 7, 8].forEach((c) => (emptyRow.getCell(c).numFmt = CURRENCY_FORMAT));
        applyDataCellStyle(emptyRow, false);
    } else {
        storeCommissions.forEach((st, idx) => {
            const elig = Number(st.eligibleOrders || 0);
            const commRev = Number(st.commissionableRevenue || 0);
            const commAmt = Number(st.platformCommission || 0);
            const storeAmt = Number(st.storeNetEarnings || 0);
            const refAmt = Number(st.totalRefunded || 0);

            sEligible += elig;
            sCommissionable += commRev;
            sCommission += commAmt;
            sStoreNet += storeAmt;
            sRefund += refAmt;

            const row = storeSheet.addRow([
                idx + 1,
                st.name,
                elig,
                commRev,
                `${Number(st.commissionRate ?? DEFAULT_COMMISSION_RATE)}%`,
                commAmt,
                storeAmt,
                refAmt,
                SHOP_STATUS_LABELS[st.status] || st.status || "—"
            ]);
            row.getCell(1).alignment = { horizontal: "center" };
            row.getCell(3).numFmt = INTEGER_FORMAT;
            row.getCell(3).alignment = { horizontal: "right" };
            row.getCell(5).alignment = { horizontal: "center" };
            [4, 6, 7, 8].forEach((c) => {
                row.getCell(c).numFmt = CURRENCY_FORMAT;
                row.getCell(c).alignment = { horizontal: "right" };
            });
            row.getCell(6).font = { bold: true, color: { argb: "FF0878DF" } };
            applyDataCellStyle(row, idx % 2 === 1);
        });
    }

    const storeTotalRow = storeSheet.addRow([
        "",
        "Tổng cộng",
        sEligible,
        sCommissionable,
        rateLabel,
        sCommission,
        sStoreNet,
        sRefund,
        `${storeCommissions.length} cửa hàng`
    ]);
    storeTotalRow.getCell(3).numFmt = INTEGER_FORMAT;
    storeTotalRow.getCell(3).alignment = { horizontal: "right" };
    storeTotalRow.getCell(5).alignment = { horizontal: "center" };
    [4, 6, 7, 8].forEach((c) => {
        storeTotalRow.getCell(c).numFmt = CURRENCY_FORMAT;
        storeTotalRow.getCell(c).alignment = { horizontal: "right" };
    });
    applyTotalRowStyle(storeTotalRow);
    autoFitColumns(storeSheet, 14, 34);
    storeSheet.getColumn(1).width = 8;

    // -----------------------------------------------------------------
    // Sheet 3: Chi tiết đơn hàng
    // -----------------------------------------------------------------
    const orderSheet = workbook.addWorksheet("Chi tiết đơn hàng", {
        views: [{ state: "frozen", ySplit: 1 }]
    });
    const orderHeader = orderSheet.addRow([
        "Mã đơn",
        "Ngày đặt",
        "Cửa hàng",
        "Giá trị món ăn",
        "Giảm giá cửa hàng",
        "Giảm giá sàn",
        "Doanh thu tính hoa hồng",
        "Hoa hồng sàn",
        "Doanh thu cửa hàng được hưởng",
        "Trạng thái thanh toán",
        "Trạng thái"
    ]);
    styleTableHeaderRow(orderHeader);
    orderSheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1, column: 11 }
    };

    let oFoodSum = 0;
    let oStoreDisc = 0;
    let oPlatDisc = 0;
    let oCommRev = 0;
    let oCommAmt = 0;
    let oStoreNet = 0;

    if (orderCommissions.length === 0) {
        const emptyRow = orderSheet.addRow([
            "",
            "",
            "Không có đơn hàng trong khoảng thời gian này",
            0,
            0,
            0,
            0,
            0,
            0,
            "—",
            "—"
        ]);
        [4, 5, 6, 7, 8, 9].forEach((c) => (emptyRow.getCell(c).numFmt = CURRENCY_FORMAT));
        applyDataCellStyle(emptyRow, false);
    } else {
        orderCommissions.forEach((ord, idx) => {
            if (ord.isEligible) {
                oFoodSum += Number(ord.netFoodSubtotal ?? ord.foodSubtotal ?? 0);
                oStoreDisc += Number(ord.storeDiscountAmount || 0);
                oPlatDisc += Number(ord.platformDiscountAmount || 0);
                oCommRev += Number(ord.commissionableRevenue || 0);
                oCommAmt += Number(ord.platformCommission || 0);
                oStoreNet += Number(ord.storeNetEarnings || 0);
            }

            const paymentStatusLabel =
                ord.paymentStatus === PAYMENT_STATUS.PAID && Number(ord.refundedAmount || 0) > 0
                    ? "Thành công (Hoàn 1 phần)"
                    : PAYMENT_STATUS_LABELS[ord.paymentStatus] || ord.paymentStatus || "—";

            const row = orderSheet.addRow([
                `#${ord.id}`,
                formatDateTimeVi(ord.createdAt),
                ord.shopName || "—",
                Number(ord.foodSubtotal || 0),
                Number(ord.storeDiscountAmount || 0),
                Number(ord.platformDiscountAmount || 0),
                Number(ord.commissionableRevenue || 0),
                Number(ord.platformCommission || 0),
                Number(ord.storeNetEarnings || 0),
                paymentStatusLabel,
                ORDER_STATUS_LABELS[ord.status] || ord.status || "—"
            ]);
            row.getCell(1).alignment = { horizontal: "center" };
            row.getCell(2).alignment = { horizontal: "center" };
            [4, 5, 6, 7, 8, 9].forEach((c) => {
                row.getCell(c).numFmt = CURRENCY_FORMAT;
                row.getCell(c).alignment = { horizontal: "right" };
            });
            row.getCell(8).font = {
                bold: ord.platformCommission > 0,
                color: { argb: ord.platformCommission > 0 ? "FF0878DF" : "FF64748B" }
            };
            applyDataCellStyle(row, idx % 2 === 1);
        });
    }

    const orderTotalRow = orderSheet.addRow([
        "Tổng cộng",
        `${orderCommissions.length} đơn`,
        `${commission.eligibleOrders || 0} đơn hợp lệ`,
        oFoodSum,
        oStoreDisc,
        oPlatDisc,
        oCommRev,
        oCommAmt,
        oStoreNet,
        "",
        ""
    ]);
    orderTotalRow.getCell(1).alignment = { horizontal: "center" };
    orderTotalRow.getCell(2).alignment = { horizontal: "center" };
    [4, 5, 6, 7, 8, 9].forEach((c) => {
        orderTotalRow.getCell(c).numFmt = CURRENCY_FORMAT;
        orderTotalRow.getCell(c).alignment = { horizontal: "right" };
    });
    applyTotalRowStyle(orderTotalRow);
    autoFitColumns(orderSheet, 12, 34);

    // -----------------------------------------------------------------
    // Sheet 4: Thống kê theo ngày
    // -----------------------------------------------------------------
    const dailySheet = workbook.addWorksheet("Thống kê theo ngày", {
        views: [{ state: "frozen", ySplit: 1 }]
    });
    const dailyHeader = dailySheet.addRow([
        "Ngày",
        "Tổng đơn hợp lệ",
        "Doanh thu tính hoa hồng",
        "Hoa hồng sàn",
        "Doanh thu cửa hàng được hưởng",
        "Tiền hoàn trả"
    ]);
    styleTableHeaderRow(dailyHeader);
    dailySheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1, column: 6 }
    };

    let dEligOrd = 0;
    let dCommRev = 0;
    let dCommAmt = 0;
    let dStoreNet = 0;
    let dRefund = 0;

    if (dailyRows.length === 0) {
        const emptyRow = dailySheet.addRow(["Không có dữ liệu theo ngày", 0, 0, 0, 0, 0]);
        emptyRow.getCell(2).numFmt = INTEGER_FORMAT;
        [3, 4, 5, 6].forEach((c) => (emptyRow.getCell(c).numFmt = CURRENCY_FORMAT));
        applyDataCellStyle(emptyRow, false);
    } else {
        dailyRows.forEach((d, idx) => {
            const elig = Number(d.eligibleOrders ?? d.completedOrders ?? 0);
            const commRev = Number(d.commissionableRevenue ?? 0);
            const commAmt = Number(d.platformCommission ?? 0);
            const storeAmt = Number(d.storeNetEarnings ?? 0);
            const refAmt = Number(d.refundedAmount ?? 0);

            dEligOrd += elig;
            dCommRev += commRev;
            dCommAmt += commAmt;
            dStoreNet += storeAmt;
            dRefund += refAmt;

            const row = dailySheet.addRow([
                formatIsoToViDate(d.period),
                elig,
                commRev,
                commAmt,
                storeAmt,
                refAmt
            ]);
            row.getCell(1).alignment = { horizontal: "center" };
            row.getCell(2).numFmt = INTEGER_FORMAT;
            row.getCell(2).alignment = { horizontal: "right" };
            [3, 4, 5, 6].forEach((c) => {
                row.getCell(c).numFmt = CURRENCY_FORMAT;
                row.getCell(c).alignment = { horizontal: "right" };
            });
            row.getCell(4).font = { bold: commAmt > 0, color: { argb: "FF0878DF" } };
            applyDataCellStyle(row, idx % 2 === 1);
        });
    }

    const dailyTotalRow = dailySheet.addRow([
        "Tổng cộng",
        dEligOrd,
        dCommRev,
        dCommAmt,
        dStoreNet,
        dRefund
    ]);
    dailyTotalRow.getCell(1).alignment = { horizontal: "center" };
    dailyTotalRow.getCell(2).numFmt = INTEGER_FORMAT;
    dailyTotalRow.getCell(2).alignment = { horizontal: "right" };
    [3, 4, 5, 6].forEach((c) => {
        dailyTotalRow.getCell(c).numFmt = CURRENCY_FORMAT;
        dailyTotalRow.getCell(c).alignment = { horizontal: "right" };
    });
    applyTotalRowStyle(dailyTotalRow);
    autoFitColumns(dailySheet, 16, 32);

    const buffer = await workbook.xlsx.writeBuffer();
    return {
        buffer: Buffer.from(buffer),
        fileName: buildAdminExportFileName(stats.range, preset, exportedAt)
    };
};
