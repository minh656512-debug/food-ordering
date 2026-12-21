import prisma from "./prisma.js";

let initialized = false;
let initPromise = null;

const COLUMN_MIGRATIONS = [
    {
        table: "danh_muc",
        column: "bieutuong",
        sql: "ALTER TABLE DANH_MUC ADD COLUMN BieuTuong VARCHAR(50) NULL DEFAULT 'utensils'"
    },
    {
        table: "danh_muc",
        column: "trangthai",
        sql: "ALTER TABLE DANH_MUC ADD COLUMN TrangThai VARCHAR(20) NOT NULL DEFAULT 'VISIBLE'"
    },
    {
        table: "cua_hang",
        column: "anhdaidien",
        sql: "ALTER TABLE CUA_HANG ADD COLUMN AnhDaiDien VARCHAR(500) NULL"
    },
    {
        table: "cua_hang",
        column: "anhbia",
        sql: "ALTER TABLE CUA_HANG ADD COLUMN AnhBia VARCHAR(500) NULL"
    },
    {
        table: "cua_hang",
        column: "loaihinhamthuc",
        sql: "ALTER TABLE CUA_HANG ADD COLUMN LoaiHinhAmThuc VARCHAR(100) NULL"
    },
    {
        table: "cua_hang",
        column: "anhgiayphep",
        sql: "ALTER TABLE CUA_HANG ADD COLUMN AnhGiayPhep VARCHAR(500) NULL"
    },
    {
        table: "tai_khoan",
        column: "anhdaidien",
        sql: "ALTER TABLE TAI_KHOAN ADD COLUMN AnhDaiDien VARCHAR(500) NULL"
    }
];

const CREATE_SHOP_FOLLOW_TABLE_SQL = `CREATE TABLE IF NOT EXISTS CUA_HANG_THEO_DOI (
  MaTheoDoi             INT         NOT NULL AUTO_INCREMENT,
  KHACH_HANGMaKhachHang INT         NOT NULL,
  CUA_HANGMaCuaHang     INT         NOT NULL,
  NgayTheoDoi           DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (MaTheoDoi),
  CONSTRAINT uq_theo_doi_khach_cua_hang UNIQUE (KHACH_HANGMaKhachHang, CUA_HANGMaCuaHang),
  INDEX idx_theo_doi_khach_ngay (KHACH_HANGMaKhachHang, NgayTheoDoi),
  INDEX idx_theo_doi_cua_hang (CUA_HANGMaCuaHang),
  CONSTRAINT fk_theo_doi_khach
    FOREIGN KEY (KHACH_HANGMaKhachHang) REFERENCES KHACH_HANG (MaKhachHang) ON DELETE CASCADE,
  CONSTRAINT fk_theo_doi_cua_hang
    FOREIGN KEY (CUA_HANGMaCuaHang) REFERENCES CUA_HANG (MaCuaHang) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const BACKFILL_CATEGORY_ICONS_SQL = `UPDATE DANH_MUC
SET BieuTuong = CASE MaDanhMuc
  WHEN 1 THEN 'utensils'
  WHEN 2 THEN 'soup'
  WHEN 3 THEN 'coffee'
  WHEN 4 THEN 'cookie'
  WHEN 5 THEN 'cake'
  ELSE COALESCE(NULLIF(BieuTuong, ''), 'utensils')
END
WHERE MaDanhMuc IN (1, 2, 3, 4, 5)
  AND (BieuTuong IS NULL OR BieuTuong = '' OR BieuTuong = 'utensils')`;

export const ensureFullAppSchema = async (db = prisma) => {
    if (initialized && db === prisma) return;
    if (
        !db ||
        typeof db.$queryRawUnsafe !== "function" ||
        typeof db.$executeRawUnsafe !== "function"
    ) {
        if (db === prisma) initialized = true;
        return;
    }
    if (initPromise && db === prisma) return initPromise;

    const run = async () => {
        for (const item of COLUMN_MIGRATIONS) {
            try {
                const cols = await db.$queryRawUnsafe(
                    `SELECT COLUMN_NAME
                     FROM INFORMATION_SCHEMA.COLUMNS
                     WHERE TABLE_SCHEMA = DATABASE()
                       AND LOWER(TABLE_NAME) = '${item.table}'
                       AND LOWER(COLUMN_NAME) = '${item.column}'`
                );
                if (!Array.isArray(cols) || cols.length === 0) {
                    await db.$executeRawUnsafe(item.sql);
                }
            } catch {
                // Bỏ qua trong môi trường mock hoặc cột đã tồn tại
            }
        }

        try {
            await db.$executeRawUnsafe(CREATE_SHOP_FOLLOW_TABLE_SQL);
        } catch {
            // Bỏ qua nếu bảng đã tồn tại hoặc mock
        }

        try {
            await db.$executeRawUnsafe(BACKFILL_CATEGORY_ICONS_SQL);
        } catch {
            // Bỏ qua nếu mock
        }

        if (db === prisma) initialized = true;
    };

    if (db === prisma) {
        initPromise = run().finally(() => {
            initPromise = null;
        });
        return initPromise;
    }

    return run();
};
