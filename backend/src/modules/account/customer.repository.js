import prisma from "../../config/prisma.js";

// Repository của bảng KHACH_HANG (Customer).

const withAccount = { account: { select: { username: true, status: true, avatar: true } } };

export const findByAccountId = (accountId, db = prisma) =>
    db.customer.findUnique({ where: { accountId }, include: withAccount });

// Bản nhẹ, chỉ lấy id (dùng cho getCurrentCustomerId)
export const findIdByAccountId = (accountId, db = prisma) =>
    db.customer.findUnique({ where: { accountId }, select: { id: true } });

export const findByEmail = (email, db = prisma) =>
    db.customer.findUnique({ where: { email }, select: { id: true } });

export const findByPhone = (phone, db = prisma) =>
    db.customer.findUnique({ where: { phone }, select: { id: true } });

export const create = (data, db = prisma) => db.customer.create({ data });

export const update = (id, data, db = prisma) =>
    db.customer.update({ where: { id }, data, include: withAccount });

// Cộng thêm điểm bằng increment của database (an toàn khi hai đơn hoàn tất cùng lúc,
// không đọc rồi ghi lại như cách `points = old + n`).
export const addLoyaltyPoints = (id, points, db = prisma) =>
    db.customer.update({ where: { id }, data: { loyaltyPoints: { increment: points } } });
