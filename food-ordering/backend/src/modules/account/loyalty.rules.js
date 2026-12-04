// Quy tắc tích điểm khách hàng (BE1 sở hữu). Hàm thuần, không đụng database nên dễ kiểm thử.

// Mỗi 10.000 đồng của tổng tiền đơn được 1 điểm. Nhóm có thể đổi tỉ lệ tại đây.
export const LOYALTY_VND_PER_POINT = 10000;

// Điểm nhận được từ một đơn: làm tròn xuống, không bao giờ âm.
// totalAmount có thể là Number, chuỗi số hoặc Decimal của Prisma.
export const calculateLoyaltyPoints = (totalAmount) => {
    const amount = Number(totalAmount);
    if (!Number.isFinite(amount) || amount <= 0) return 0;
    return Math.floor(amount / LOYALTY_VND_PER_POINT);
};
