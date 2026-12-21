import prisma from "../../config/prisma.js";

// Repository của bảng NGUOI_BAN (Seller).

const withAccount = { account: { select: { id: true, username: true, status: true, avatar: true } } };

export const findByAccountId = (accountId, db = prisma) =>
    db.seller.findUnique({ where: { accountId }, include: withAccount });

// Bản nhẹ, chỉ lấy id (dùng cho getCurrentSellerId)
export const findIdByAccountId = (accountId, db = prisma) =>
    db.seller.findUnique({ where: { accountId }, select: { id: true } });

export const findByEmail = (email, db = prisma) =>
    db.seller.findUnique({ where: { email }, select: { id: true } });

export const findByPhone = (phone, db = prisma) =>
    db.seller.findUnique({ where: { phone }, select: { id: true } });

export const create = (data, db = prisma) => db.seller.create({ data });

export const update = (id, data, db = prisma) =>
    db.seller.update({ where: { id }, data, include: withAccount });

export const findById = (id, db = prisma) =>
    db.seller.findUnique({ where: { id }, include: withAccount });

// Người bán đang chờ duyệt: tài khoản PENDING_APPROVAL và có cửa hàng PENDING_APPROVAL.
// Kèm đúng 1 cửa hàng mới nhất (shops[0]) để tránh truy vấn lặp từng người.
export const findPendingPage = async (skip, take, db = prisma) => {
    const where = {
        account: { status: "PENDING_APPROVAL" },
        shops: { some: { status: "PENDING_APPROVAL" } }
    };
    const [rows, total] = await Promise.all([
        db.seller.findMany({
            where,
            include: { ...withAccount, shops: { orderBy: { id: "desc" }, take: 1 } },
            orderBy: { id: "asc" },
            skip,
            take
        }),
        db.seller.count({ where })
    ]);
    return { rows, total };
};

// Toàn bộ người bán đã từng gửi hồ sơ cửa hàng (phục vụ Admin duyệt/xem lại cả OPEN, CLOSED, REJECTED).
export const findAllApplicationsPage = async ({ status } = {}, skip, take, db = prisma) => {
    const where = {
        shops: { some: status ? { status } : {} }
    };
    const [rows, total] = await Promise.all([
        db.seller.findMany({
            where,
            include: { ...withAccount, shops: { orderBy: { id: "desc" }, take: 1 } },
            orderBy: { id: "asc" },
            skip,
            take
        }),
        db.seller.count({ where })
    ]);
    return { rows, total };
};
