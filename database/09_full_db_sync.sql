-- =====================================================================
-- Migration 09: Đồng bộ toàn diện schema DB (không xóa dữ liệu hiện có)
--   1. DANH_MUC: thêm BieuTuong (icon), TrangThai (VISIBLE | HIDDEN)
--   2. CUA_HANG: thêm AnhDaiDien, AnhBia, LoaiHinhAmThuc, AnhGiayPhep
--   3. TAI_KHOAN: thêm AnhDaiDien
--   4. Tạo bảng CUA_HANG_THEO_DOI (theo dõi nhà hàng theo từng khách hàng)
-- Idempotent - chuẩn MySQL 8+ (an toàn khi chạy nhiều lần)
-- =====================================================================

USE food_ordering;
SET NAMES utf8mb4;

-- ---------------------------------------------------------------------
-- 1. Mở rộng DANH_MUC
-- ---------------------------------------------------------------------
SET @sql_stmt = (
  SELECT IF(
    NOT EXISTS(
      SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'danh_muc' AND LOWER(COLUMN_NAME) = 'bieutuong'
    ),
    'ALTER TABLE DANH_MUC ADD COLUMN BieuTuong VARCHAR(50) NULL DEFAULT ''utensils''',
    'SELECT 1'
  )
);
PREPARE stmt_exec FROM @sql_stmt;
EXECUTE stmt_exec;
DEALLOCATE PREPARE stmt_exec;

SET @sql_stmt = (
  SELECT IF(
    NOT EXISTS(
      SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'danh_muc' AND LOWER(COLUMN_NAME) = 'trangthai'
    ),
    'ALTER TABLE DANH_MUC ADD COLUMN TrangThai VARCHAR(20) NOT NULL DEFAULT ''VISIBLE''',
    'SELECT 1'
  )
);
PREPARE stmt_exec FROM @sql_stmt;
EXECUTE stmt_exec;
DEALLOCATE PREPARE stmt_exec;

-- Backfill biểu tượng mặc định cho 5 danh mục gốc (ID 1..5)
UPDATE DANH_MUC
SET BieuTuong = CASE MaDanhMuc
  WHEN 1 THEN 'utensils'
  WHEN 2 THEN 'soup'
  WHEN 3 THEN 'coffee'
  WHEN 4 THEN 'cookie'
  WHEN 5 THEN 'cake'
  ELSE COALESCE(NULLIF(BieuTuong, ''), 'utensils')
END
WHERE MaDanhMuc IN (1, 2, 3, 4, 5)
  AND (BieuTuong IS NULL OR BieuTuong = '' OR BieuTuong = 'utensils');

-- ---------------------------------------------------------------------
-- 2. Mở rộng CUA_HANG (ảnh đại diện, ảnh bìa, loại hình ẩm thực, giấy phép)
-- ---------------------------------------------------------------------
SET @sql_stmt = (
  SELECT IF(
    NOT EXISTS(
      SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'cua_hang' AND LOWER(COLUMN_NAME) = 'anhdaidien'
    ),
    'ALTER TABLE CUA_HANG ADD COLUMN AnhDaiDien VARCHAR(500) NULL',
    'SELECT 1'
  )
);
PREPARE stmt_exec FROM @sql_stmt;
EXECUTE stmt_exec;
DEALLOCATE PREPARE stmt_exec;

SET @sql_stmt = (
  SELECT IF(
    NOT EXISTS(
      SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'cua_hang' AND LOWER(COLUMN_NAME) = 'anhbia'
    ),
    'ALTER TABLE CUA_HANG ADD COLUMN AnhBia VARCHAR(500) NULL',
    'SELECT 1'
  )
);
PREPARE stmt_exec FROM @sql_stmt;
EXECUTE stmt_exec;
DEALLOCATE PREPARE stmt_exec;

SET @sql_stmt = (
  SELECT IF(
    NOT EXISTS(
      SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'cua_hang' AND LOWER(COLUMN_NAME) = 'loaihinhamthuc'
    ),
    'ALTER TABLE CUA_HANG ADD COLUMN LoaiHinhAmThuc VARCHAR(100) NULL',
    'SELECT 1'
  )
);
PREPARE stmt_exec FROM @sql_stmt;
EXECUTE stmt_exec;
DEALLOCATE PREPARE stmt_exec;

SET @sql_stmt = (
  SELECT IF(
    NOT EXISTS(
      SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'cua_hang' AND LOWER(COLUMN_NAME) = 'anhgiayphep'
    ),
    'ALTER TABLE CUA_HANG ADD COLUMN AnhGiayPhep VARCHAR(500) NULL',
    'SELECT 1'
  )
);
PREPARE stmt_exec FROM @sql_stmt;
EXECUTE stmt_exec;
DEALLOCATE PREPARE stmt_exec;

-- ---------------------------------------------------------------------
-- 3. Mở rộng TAI_KHOAN (ảnh đại diện người dùng)
-- ---------------------------------------------------------------------
SET @sql_stmt = (
  SELECT IF(
    NOT EXISTS(
      SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'tai_khoan' AND LOWER(COLUMN_NAME) = 'anhdaidien'
    ),
    'ALTER TABLE TAI_KHOAN ADD COLUMN AnhDaiDien VARCHAR(500) NULL',
    'SELECT 1'
  )
);
PREPARE stmt_exec FROM @sql_stmt;
EXECUTE stmt_exec;
DEALLOCATE PREPARE stmt_exec;

-- ---------------------------------------------------------------------
-- 4. Bảng CUA_HANG_THEO_DOI (Khách hàng theo dõi nhà hàng)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS CUA_HANG_THEO_DOI (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
