import prisma from "../../config/prisma.js";

// Repository của bảng CUA_HANG (Shop).

export const create = (data, db = prisma) => db.shop.create({ data });

export const findById = (id, db = prisma) => db.shop.findUnique({ where: { id } });

// Cửa hàng đăng ký gần nhất của một người bán
export const findLatestBySellerId = (sellerId, db = prisma) =>
    db.shop.findFirst({ where: { sellerId }, orderBy: { id: "desc" } });

export const update = (id, data, db = prisma) => db.shop.update({ where: { id }, data });

// Đổi trạng thái CÓ ĐIỀU KIỆN (xem auth.repository.updateStatusIf). `data` gồm status và có thể rejectReason.
export const updateStatusIf = async (id, fromStatuses, data, db = prisma) => {
    const result = await db.shop.updateMany({
        where: { id, status: { in: fromStatuses } },
        data
    });
    return result.count;
};

// ---- API công khai: chỉ cửa hàng đang mở (OPEN) và chủ quán hoạt động (ACTIVE) ----
export const searchOpen = async ({ keyword }, skip, take, db = prisma) => {
    const where = {
        status: "OPEN",
        seller: { account: { status: "ACTIVE" } },
        ...(keyword && { name: { contains: keyword } })
    };
    const [rows, total] = await Promise.all([
        db.shop.findMany({ where, orderBy: { id: "asc" }, skip, take }),
        db.shop.count({ where })
    ]);
    return { rows, total };
};

export const findOpenById = (id, db = prisma) =>
    db.shop.findFirst({ where: { id, status: "OPEN", seller: { account: { status: "ACTIVE" } } } });
