-- =====================================================================
-- Migration: Hỗ trợ danh mục món ăn nhiều cấp (Cấp 1 -> Cấp 2 -> Cấp 3)
-- Idempotent - chuẩn MySQL 8+ / 26.x (an toàn khi chạy nhiều lần)
-- =====================================================================

USE food_ordering;
SET NAMES utf8mb4;

-- 1. Thêm cột MaDanhMucCha (self-referencing) vào DANH_MUC
SET @sql_stmt = (
  SELECT IF(
    NOT EXISTS(
      SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND LOWER(TABLE_NAME) = 'danh_muc'
        AND LOWER(COLUMN_NAME) = 'madanhmuccha'
    ),
    'ALTER TABLE DANH_MUC ADD COLUMN MaDanhMucCha INT NULL AFTER MoTa',
    'SELECT 1'
  )
);
PREPARE stmt_exec FROM @sql_stmt;
EXECUTE stmt_exec;
DEALLOCATE PREPARE stmt_exec;

SET @sql_stmt = (
  SELECT IF(
    NOT EXISTS(
      SELECT 1 FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE()
        AND LOWER(TABLE_NAME) = 'danh_muc'
        AND LOWER(INDEX_NAME) = 'idx_danh_muc_cha'
    ),
    'CREATE INDEX idx_danh_muc_cha ON DANH_MUC (MaDanhMucCha)',
    'SELECT 1'
  )
);
PREPARE stmt_exec FROM @sql_stmt;
EXECUTE stmt_exec;
DEALLOCATE PREPARE stmt_exec;

SET @sql_stmt = (
  SELECT IF(
    NOT EXISTS(
      SELECT 1 FROM information_schema.TABLE_CONSTRAINTS
      WHERE CONSTRAINT_SCHEMA = DATABASE()
        AND LOWER(TABLE_NAME) = 'danh_muc'
        AND LOWER(CONSTRAINT_NAME) = 'fk_danh_muc_cha'
    ),
    'ALTER TABLE DANH_MUC ADD CONSTRAINT fk_danh_muc_cha FOREIGN KEY (MaDanhMucCha) REFERENCES DANH_MUC (MaDanhMuc) ON DELETE SET NULL',
    'SELECT 1'
  )
);
PREPARE stmt_exec FROM @sql_stmt;
EXECUTE stmt_exec;
DEALLOCATE PREPARE stmt_exec;

-- 2. Đảm bảo 5 danh mục cấp 1 giữ MaDanhMucCha = NULL
UPDATE DANH_MUC
SET MaDanhMucCha = NULL
WHERE MaDanhMuc IN (1, 2, 3, 4, 5);

-- 3. Seed danh mục cấp 2 (101..113)
INSERT INTO DANH_MUC (MaDanhMuc, TenDanhMuc, MoTa, MaDanhMucCha) VALUES
  (101, 'Cơm tấm',                'Các món cơm tấm sườn bì chả',      1),
  (102, 'Cơm gà',                 'Cơm gà xối mỡ, cơm gà luộc',        1),
  (103, 'Cơm chiên & Cơm rang',   'Các món cơm chiên và cơm rang',     1),
  (104, 'Bún',                    'Bún chả, bún bò Huế, bún riêu',     2),
  (105, 'Phở',                    'Phở bò, phở gà truyền thống',       2),
  (106, 'Mì',                     'Mì xào, mì nước, mì trộn',          2),
  (107, 'Trà & Trà sữa',          'Trà trái cây, trà sữa trân châu',   3),
  (108, 'Cà phê',                 'Cà phê phin, cà phê sữa đá',        3),
  (109, 'Nước ép & Sinh tố',      'Nước chanh tươi, sinh tố trái cây', 3),
  (110, 'Đồ chiên',               'Nem rán, khoai tây chiên giòn',     4),
  (111, 'Gỏi cuốn',               'Gỏi cuốn tôm thịt tươi ngon',       4),
  (112, 'Chè',                    'Chè khúc bạch và các món chè mát',  5),
  (113, 'Bánh ngọt & Flan',       'Bánh flan caramel, bánh ngọt',      5)
ON DUPLICATE KEY UPDATE
  TenDanhMuc = VALUES(TenDanhMuc),
  MoTa = VALUES(MoTa),
  MaDanhMucCha = VALUES(MaDanhMucCha);

-- 4. Seed danh mục cấp 3 (201..207)
INSERT INTO DANH_MUC (MaDanhMuc, TenDanhMuc, MoTa, MaDanhMucCha) VALUES
  (201, 'Cơm tấm sườn',           'Cơm tấm sườn nướng mật ong',        101),
  (202, 'Cơm tấm sườn bì chả',    'Cơm tấm đầy đủ sườn bì chả trứng',  101),
  (203, 'Bún chả',                'Bún chả nướng than hoa Hà Nội',     104),
  (204, 'Bún bò',                 'Bún bò Huế chuẩn vị',               104),
  (205, 'Bún riêu',               'Bún riêu cua đồng truyền thống',    104),
  (206, 'Phở bò',                 'Phở bò tái, nạm, gầu',              105),
  (207, 'Phở gà',                 'Phở gà ta xé phay',                 105)
ON DUPLICATE KEY UPDATE
  TenDanhMuc = VALUES(TenDanhMuc),
  MoTa = VALUES(MoTa),
  MaDanhMucCha = VALUES(MaDanhMucCha);

-- 5. Gán 21 món ăn mẫu vào đúng danh mục con tương ứng
UPDATE MON_AN SET DANH_MUCMaDanhMuc = 201 WHERE MaMonAn = 1;
UPDATE MON_AN SET DANH_MUCMaDanhMuc = 202 WHERE MaMonAn = 2;
UPDATE MON_AN SET DANH_MUCMaDanhMuc = 102 WHERE MaMonAn = 3;
UPDATE MON_AN SET DANH_MUCMaDanhMuc = 103 WHERE MaMonAn = 4;
UPDATE MON_AN SET DANH_MUCMaDanhMuc = 203 WHERE MaMonAn = 5;
UPDATE MON_AN SET DANH_MUCMaDanhMuc = 204 WHERE MaMonAn = 6;
UPDATE MON_AN SET DANH_MUCMaDanhMuc = 109 WHERE MaMonAn = 7;
UPDATE MON_AN SET DANH_MUCMaDanhMuc = 107 WHERE MaMonAn = 8;
UPDATE MON_AN SET DANH_MUCMaDanhMuc = 112 WHERE MaMonAn = 9;
UPDATE MON_AN SET DANH_MUCMaDanhMuc = 110 WHERE MaMonAn = 10;
UPDATE MON_AN SET DANH_MUCMaDanhMuc = 206 WHERE MaMonAn = 11;
UPDATE MON_AN SET DANH_MUCMaDanhMuc = 207 WHERE MaMonAn = 12;
UPDATE MON_AN SET DANH_MUCMaDanhMuc = 106 WHERE MaMonAn = 13;
UPDATE MON_AN SET DANH_MUCMaDanhMuc = 107 WHERE MaMonAn = 14;
UPDATE MON_AN SET DANH_MUCMaDanhMuc = 108 WHERE MaMonAn = 15;
UPDATE MON_AN SET DANH_MUCMaDanhMuc = 109 WHERE MaMonAn = 16;
UPDATE MON_AN SET DANH_MUCMaDanhMuc = 113 WHERE MaMonAn = 17;
UPDATE MON_AN SET DANH_MUCMaDanhMuc = 110 WHERE MaMonAn = 18;
UPDATE MON_AN SET DANH_MUCMaDanhMuc = 111 WHERE MaMonAn = 19;
UPDATE MON_AN SET DANH_MUCMaDanhMuc = 103 WHERE MaMonAn = 20;
UPDATE MON_AN SET DANH_MUCMaDanhMuc = 205 WHERE MaMonAn = 21;
