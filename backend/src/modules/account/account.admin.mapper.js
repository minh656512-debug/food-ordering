// Tài khoản trả cho admin. Liệt kê từng trường để KHÔNG bao giờ lộ mật khẩu đã mã hóa.
// Họ tên, email, số điện thoại lấy từ hồ sơ khách hàng hoặc người bán (admin không có hồ sơ).
export const toAccountResponse = (account) => {
    const profile = account.customer ?? account.seller ?? null;
    const latestShop = account.seller?.shops?.[0] ?? null;
    return {
        id: account.id,
        username: account.username,
        role: account.role,
        status: account.status,
        avatar: account.avatar ?? null,
        fullName: profile?.fullName ?? null,
        email: profile?.email ?? null,
        phone: profile?.phone ?? null,
        address: account.customer?.address ?? latestShop?.address ?? null,
        loyaltyPoints: account.customer ? Number(account.customer.loyaltyPoints ?? 0) : null,
        shopName: latestShop?.name ?? null,
        createdAt: account.createdAt.toISOString()
    };
};
