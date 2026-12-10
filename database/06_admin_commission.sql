-- Migration: Thêm cột tỷ lệ hoa hồng mặc định 3.00% trên DON_HANG để lưu lịch sử đối soát hoa hồng Admin
USE food_ordering;
SET NAMES utf8mb4;

SET @db_name = DATABASE();

SET @col_exists = (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = @db_name
      AND LOWER(TABLE_NAME) = 'don_hang'
      AND LOWER(COLUMN_NAME) = 'tylehoahong'
);

SET @sql = IF(
    @col_exists = 0,
    'ALTER TABLE DON_HANG ADD COLUMN TyLeHoaHong DECIMAL(5, 2) NOT NULL DEFAULT 3.00 AFTER PhiDichVu',
    'SELECT 1'
);

PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

UPDATE DON_HANG SET TyLeHoaHong = 3.00 WHERE MaDonHang > 0 AND TyLeHoaHong IS NULL;
