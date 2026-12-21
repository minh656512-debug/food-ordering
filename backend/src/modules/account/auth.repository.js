import prisma from "../../config/prisma.js";

// Repository của bảng TAI_KHOAN (Account).
// Tham số `db` mặc định là prisma; truyền `tx` của prisma.$transaction để chạy trong transaction.

// Lấy kèm hồ sơ để lúc đăng nhập biết tên hiển thị
export const findByUsername = (username, db = prisma) =>
    db.account.findUnique({
        where: { username },
        include: {
            customer: { select: { id: true, fullName: true, phone: true, address: true } },
            seller: { select: { id: true, fullName: true, phone: true } }
        }
    });

export const findById = (id, db = prisma) => db.account.findUnique({ where: { id } });

export const create = (data, db = prisma) => db.account.create({ data });

export const updatePassword = (id, passwordHash, db = prisma) =>
    db.account.update({ where: { id }, data: { password: passwordHash } });

export const updateAvatar = (id, avatar, db = prisma) =>
    db.account.update({
        where: { id },
        data: { avatar: avatar || null },
        select: { id: true, avatar: true }
    });

// ---- Dùng cho middleware auth và trang quản lý tài khoản của admin ----

// Chỉ lấy trạng thái, nhẹ vì middleware auth gọi ở mọi request
export const findStatusById = (id, db = prisma) =>
    db.account.findUnique({ where: { id }, select: { id: true, status: true } });

// Kèm hồ sơ để hiển thị họ tên, email, số điện thoại. KHÔNG select mật khẩu.
const accountListSelect = {
    id: true,
    username: true,
    role: true,
    status: true,
    avatar: true,
    createdAt: true,
    customer: { select: { fullName: true, email: true, phone: true, address: true, loyaltyPoints: true } },
    seller: {
        select: {
            fullName: true,
            email: true,
            phone: true,
            shops: {
                select: { id: true, name: true, address: true, status: true },
                orderBy: { id: "desc" },
                take: 1
            }
        }
    }
};

export const findDetailById = (id, db = prisma) =>
    db.account.findUnique({ where: { id }, select: accountListSelect });

// Tìm theo tên đăng nhập hoặc họ tên; lọc theo vai trò, trạng thái
export const findPage = async ({ role, status, keyword }, skip, take, db = prisma) => {
    const where = {
        ...(role && { role }),
        ...(status && { status }),
        ...(keyword && {
            OR: [
                { username: { contains: keyword } },
                { customer: { is: { fullName: { contains: keyword } } } },
                { seller: { is: { fullName: { contains: keyword } } } }
            ]
        })
    };
    const [rows, total] = await Promise.all([
        db.account.findMany({ where, select: accountListSelect, orderBy: { id: "asc" }, skip, take }),
        db.account.count({ where })
    ]);
    return { rows, total };
};

// Đổi trạng thái CÓ ĐIỀU KIỆN: chỉ đổi khi trạng thái hiện tại nằm trong `fromStatuses`.
// Trả về số dòng đã đổi (0 = có người khác vừa đổi trước, caller báo xung đột).
export const updateStatusIf = async (id, fromStatuses, status, db = prisma) => {
    const result = await db.account.updateMany({
        where: { id, status: { in: fromStatuses } },
        data: { status }
    });
    return result.count;
};
