// Tài khoản trả cho admin. Liệt kê từng trường để KHÔNG bao giờ lộ mật khẩu đã mã hóa.
// Họ tên, email, số điện thoại lấy từ hồ sơ khách hàng hoặc người bán (admin không có hồ sơ).
export const toAccountResponse = (account) => {
    const profile = account.customer ?? account.seller ?? null;
    return {
        id: account.id,
        username: account.username,
        role: account.role,
        status: account.status,
        fullName: profile?.fullName ?? null,
        email: profile?.email ?? null,
        phone: profile?.phone ?? null,
        createdAt: account.createdAt.toISOString()
    };
};
