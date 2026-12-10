-- =====================================================================
-- Nâng cấp hệ thống Voucher Hai Nguồn (Platform Voucher & Store Voucher)
-- & Đối soát chi phí khuyến mãi cho FoodOrder VN
-- Idempotent - chuẩn MySQL 8+ / 26.x (an toàn khi chạy nhiều lần)
-- =====================================================================

USE food_ordering;
SET NAMES utf8mb4;

-- ---------------------------------------------------------------------
-- 1. Mở rộng KHUYEN_MAI (lưu tường minh nguồn tài trợ & phạm vi)
-- ---------------------------------------------------------------------
SET @sql_stmt = (
  SELECT IF(
    NOT EXISTS(
      SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'khuyen_mai' AND LOWER(COLUMN_NAME) = 'nguontaitro'
    ),
    'ALTER TABLE KHUYEN_MAI ADD COLUMN NguonTaiTro VARCHAR(20) NOT NULL DEFAULT ''PLATFORM''',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'khuyen_mai' AND LOWER(COLUMN_NAME) = 'nguoitaoid'
    ),
    'ALTER TABLE KHUYEN_MAI ADD COLUMN NguoiTaoId INT NULL',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'khuyen_mai' AND LOWER(COLUMN_NAME) = 'vaitronguoitao'
    ),
    'ALTER TABLE KHUYEN_MAI ADD COLUMN VaiTroNguoiTao VARCHAR(20) NOT NULL DEFAULT ''ADMIN''',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'khuyen_mai' AND LOWER(COLUMN_NAME) = 'phamviapdung'
    ),
    'ALTER TABLE KHUYEN_MAI ADD COLUMN PhamViApDung VARCHAR(30) NOT NULL DEFAULT ''ALL_PLATFORM''',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'khuyen_mai' AND LOWER(COLUMN_NAME) = 'danhsachcuahang'
    ),
    'ALTER TABLE KHUYEN_MAI ADD COLUMN DanhSachCuaHang TEXT NULL',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'khuyen_mai' AND LOWER(COLUMN_NAME) = 'danhsachdanhmuc'
    ),
    'ALTER TABLE KHUYEN_MAI ADD COLUMN DanhSachDanhMuc TEXT NULL',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'khuyen_mai' AND LOWER(COLUMN_NAME) = 'danhsachmonan'
    ),
    'ALTER TABLE KHUYEN_MAI ADD COLUMN DanhSachMonAn TEXT NULL',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'khuyen_mai' AND LOWER(COLUMN_NAME) = 'hinhanhbanner'
    ),
    'ALTER TABLE KHUYEN_MAI ADD COLUMN HinhAnhBanner VARCHAR(500) NULL',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'khuyen_mai' AND LOWER(COLUMN_NAME) = 'ngaycapnhat'
    ),
    'ALTER TABLE KHUYEN_MAI ADD COLUMN NgayCapNhat DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'khuyen_mai' AND LOWER(INDEX_NAME) = 'idx_khuyen_mai_nguon_tai_tro'
    ),
    'CREATE INDEX idx_khuyen_mai_nguon_tai_tro ON KHUYEN_MAI (NguonTaiTro)',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'khuyen_mai' AND LOWER(INDEX_NAME) = 'idx_khuyen_mai_nguon_cua_hang'
    ),
    'CREATE INDEX idx_khuyen_mai_nguon_cua_hang ON KHUYEN_MAI (NguonTaiTro, CUA_HANGMaCuaHang)',
    'SELECT 1'
  )
);
PREPARE stmt_exec FROM @sql_stmt;
EXECUTE stmt_exec;
DEALLOCATE PREPARE stmt_exec;

UPDATE KHUYEN_MAI
SET
  NguonTaiTro = IF(CUA_HANGMaCuaHang IS NOT NULL, 'STORE', 'PLATFORM'),
  VaiTroNguoiTao = IF(CUA_HANGMaCuaHang IS NOT NULL, 'SELLER', 'ADMIN'),
  PhamViApDung = CASE
    WHEN CUA_HANGMaCuaHang IS NOT NULL AND MON_ANMaMonAn IS NOT NULL THEN 'SELECTED_DISHES'
    WHEN CUA_HANGMaCuaHang IS NOT NULL THEN 'SHOP_ALL'
    ELSE 'ALL_PLATFORM'
  END,
  DanhSachMonAn = IF(
    CUA_HANGMaCuaHang IS NOT NULL AND MON_ANMaMonAn IS NOT NULL AND (DanhSachMonAn IS NULL OR DanhSachMonAn = ''),
    CONCAT('[', MON_ANMaMonAn, ']'),
    DanhSachMonAn
  )
WHERE MaKhuyenMai > 0;

-- ---------------------------------------------------------------------
-- 2. Mở rộng LICH_SU_VOUCHER (snapshot kế toán + hỗ trợ kết hợp 2 voucher/đơn)
-- ---------------------------------------------------------------------
SET @sql_stmt = (
  SELECT IF(
    NOT EXISTS(
      SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'lich_su_voucher' AND LOWER(COLUMN_NAME) = 'cua_hangmacuahang'
    ),
    'ALTER TABLE LICH_SU_VOUCHER ADD COLUMN CUA_HANGMaCuaHang INT NULL',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'lich_su_voucher' AND LOWER(COLUMN_NAME) = 'nguontaitro'
    ),
    'ALTER TABLE LICH_SU_VOUCHER ADD COLUMN NguonTaiTro VARCHAR(20) NOT NULL DEFAULT ''PLATFORM''',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'lich_su_voucher' AND LOWER(COLUMN_NAME) = 'macodelucdat'
    ),
    'ALTER TABLE LICH_SU_VOUCHER ADD COLUMN MaCodeLucDat VARCHAR(50) NULL',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'lich_su_voucher' AND LOWER(COLUMN_NAME) = 'khuyen_maimakhuyenmai'
    ),
    'ALTER TABLE LICH_SU_VOUCHER ADD COLUMN KHUYEN_MAIMaKhuyenMai INT NULL',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'lich_su_voucher' AND LOWER(COLUMN_NAME) = 'tenchuongtrinhlucdat'
    ),
    'ALTER TABLE LICH_SU_VOUCHER ADD COLUMN TenChuongTrinhLucDat VARCHAR(150) NULL',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'lich_su_voucher' AND LOWER(COLUMN_NAME) = 'hinhthucgiamlucdat'
    ),
    'ALTER TABLE LICH_SU_VOUCHER ADD COLUMN HinhThucGiamLucDat VARCHAR(20) NULL',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'lich_su_voucher' AND LOWER(COLUMN_NAME) = 'giatrigiamlucdat'
    ),
    'ALTER TABLE LICH_SU_VOUCHER ADD COLUMN GiaTriGiamLucDat DECIMAL(19, 0) NULL',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'lich_su_voucher' AND LOWER(COLUMN_NAME) = 'tamtinhdonhang'
    ),
    'ALTER TABLE LICH_SU_VOUCHER ADD COLUMN TamTinhDonHang DECIMAL(19, 0) NOT NULL DEFAULT 0',
    'SELECT 1'
  )
);
PREPARE stmt_exec FROM @sql_stmt;
EXECUTE stmt_exec;
DEALLOCATE PREPARE stmt_exec;

-- PITFALL MySQL FK: tạo non-unique index trước khi xóa uq_lich_su_voucher_don
SET @sql_stmt = (
  SELECT IF(
    NOT EXISTS(
      SELECT 1 FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'lich_su_voucher' AND LOWER(INDEX_NAME) = 'idx_usage_don_hang'
    ),
    'CREATE INDEX idx_usage_don_hang ON LICH_SU_VOUCHER (DON_HANGMaDonHang)',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'lich_su_voucher' AND LOWER(INDEX_NAME) = 'idx_usage_nguon_trang_thai'
    ),
    'CREATE INDEX idx_usage_nguon_trang_thai ON LICH_SU_VOUCHER (NguonTaiTro, TrangThai, NgaySuDung)',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'lich_su_voucher' AND LOWER(INDEX_NAME) = 'idx_usage_cua_hang'
    ),
    'CREATE INDEX idx_usage_cua_hang ON LICH_SU_VOUCHER (CUA_HANGMaCuaHang)',
    'SELECT 1'
  )
);
PREPARE stmt_exec FROM @sql_stmt;
EXECUTE stmt_exec;
DEALLOCATE PREPARE stmt_exec;

-- Xóa uq_lich_su_voucher_don nếu vẫn còn tồn tại
SET @drop_uq_sql = (
  SELECT IF(
    EXISTS(
      SELECT 1 FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE()
        AND LOWER(TABLE_NAME) = 'lich_su_voucher'
        AND LOWER(INDEX_NAME) = 'uq_lich_su_voucher_don'
    ),
    'ALTER TABLE LICH_SU_VOUCHER DROP INDEX uq_lich_su_voucher_don',
    'SELECT 1'
  )
);
PREPARE stmt_drop_uq FROM @drop_uq_sql;
EXECUTE stmt_drop_uq;
DEALLOCATE PREPARE stmt_drop_uq;

-- Backfill trước khi gắn unique key mới
UPDATE LICH_SU_VOUCHER u
JOIN DON_HANG o ON o.MaDonHang = u.DON_HANGMaDonHang
JOIN MA_GIAM_GIA v ON v.MaVoucherId = u.MA_GIAM_GIAMaVoucherId
JOIN KHUYEN_MAI k ON k.MaKhuyenMai = v.KHUYEN_MAIMaKhuyenMai
SET
  u.CUA_HANGMaCuaHang = COALESCE(u.CUA_HANGMaCuaHang, o.CUA_HANGMaCuaHang),
  u.NguonTaiTro = k.NguonTaiTro,
  u.MaCodeLucDat = COALESCE(u.MaCodeLucDat, v.MaCode),
  u.KHUYEN_MAIMaKhuyenMai = COALESCE(u.KHUYEN_MAIMaKhuyenMai, k.MaKhuyenMai),
  u.TenChuongTrinhLucDat = COALESCE(u.TenChuongTrinhLucDat, k.TenChuongTrinh),
  u.HinhThucGiamLucDat = COALESCE(u.HinhThucGiamLucDat, k.HinhThucGiam),
  u.GiaTriGiamLucDat = COALESCE(u.GiaTriGiamLucDat, k.GiaTriGiam),
  u.TamTinhDonHang = IF(u.TamTinhDonHang = 0, o.TongTien + u.SoTienGiam, u.TamTinhDonHang)
WHERE u.MaLichSuVoucher > 0;

SET @add_uq_nguon_sql = (
  SELECT IF(
    NOT EXISTS(
      SELECT 1 FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE()
        AND LOWER(TABLE_NAME) = 'lich_su_voucher'
        AND LOWER(INDEX_NAME) = 'uq_lich_su_voucher_don_nguon_shop'
    ),
    'ALTER TABLE LICH_SU_VOUCHER ADD CONSTRAINT uq_lich_su_voucher_don_nguon_shop UNIQUE (DON_HANGMaDonHang, NguonTaiTro, CUA_HANGMaCuaHang)',
    'SELECT 1'
  )
);
PREPARE stmt_add_uq1 FROM @add_uq_nguon_sql;
EXECUTE stmt_add_uq1;
DEALLOCATE PREPARE stmt_add_uq1;

SET @add_uq_voucher_sql = (
  SELECT IF(
    NOT EXISTS(
      SELECT 1 FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE()
        AND LOWER(TABLE_NAME) = 'lich_su_voucher'
        AND LOWER(INDEX_NAME) = 'uq_lich_su_voucher_don_voucher'
    ),
    'ALTER TABLE LICH_SU_VOUCHER ADD CONSTRAINT uq_lich_su_voucher_don_voucher UNIQUE (DON_HANGMaDonHang, MA_GIAM_GIAMaVoucherId)',
    'SELECT 1'
  )
);
PREPARE stmt_add_uq2 FROM @add_uq_voucher_sql;
EXECUTE stmt_add_uq2;
DEALLOCATE PREPARE stmt_add_uq2;

-- ---------------------------------------------------------------------
-- 3. Mở rộng DON_HANG (tách riêng tiền món, ship, giảm sàn, giảm quán, thực nhận)
-- ---------------------------------------------------------------------
SET @sql_stmt = (
  SELECT IF(
    NOT EXISTS(
      SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'don_hang' AND LOWER(COLUMN_NAME) = 'tamtinhmonan'
    ),
    'ALTER TABLE DON_HANG ADD COLUMN TamTinhMonAn DECIMAL(19, 0) NOT NULL DEFAULT 0',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'don_hang' AND LOWER(COLUMN_NAME) = 'phigiaohang'
    ),
    'ALTER TABLE DON_HANG ADD COLUMN PhiGiaoHang DECIMAL(19, 0) NOT NULL DEFAULT 0',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'don_hang' AND LOWER(COLUMN_NAME) = 'giamgiasan'
    ),
    'ALTER TABLE DON_HANG ADD COLUMN GiamGiaSan DECIMAL(19, 0) NOT NULL DEFAULT 0',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'don_hang' AND LOWER(COLUMN_NAME) = 'giamgiacuahang'
    ),
    'ALTER TABLE DON_HANG ADD COLUMN GiamGiaCuaHang DECIMAL(19, 0) NOT NULL DEFAULT 0',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'don_hang' AND LOWER(COLUMN_NAME) = 'tonggiamgia'
    ),
    'ALTER TABLE DON_HANG ADD COLUMN TongGiamGia DECIMAL(19, 0) NOT NULL DEFAULT 0',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'don_hang' AND LOWER(COLUMN_NAME) = 'phidichvu'
    ),
    'ALTER TABLE DON_HANG ADD COLUMN PhiDichVu DECIMAL(19, 0) NOT NULL DEFAULT 0',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'don_hang' AND LOWER(COLUMN_NAME) = 'thucnhancuahang'
    ),
    'ALTER TABLE DON_HANG ADD COLUMN ThucNhanCuaHang DECIMAL(19, 0) NOT NULL DEFAULT 0',
    'SELECT 1'
  )
);
PREPARE stmt_exec FROM @sql_stmt;
EXECUTE stmt_exec;
DEALLOCATE PREPARE stmt_exec;

UPDATE DON_HANG o
LEFT JOIN (
  SELECT DON_HANGMaDonHang, COALESCE(SUM(SoLuong * DonGia), 0) AS itemsSubtotal
  FROM CHITIET_DON_HANG
  GROUP BY DON_HANGMaDonHang
) ct ON ct.DON_HANGMaDonHang = o.MaDonHang
LEFT JOIN (
  SELECT
    DON_HANGMaDonHang,
    COALESCE(SUM(CASE WHEN NguonTaiTro = 'PLATFORM' AND TrangThai = 'APPLIED' THEN SoTienGiam ELSE 0 END), 0) AS platformDisc,
    COALESCE(SUM(CASE WHEN NguonTaiTro = 'STORE' AND TrangThai = 'APPLIED' THEN SoTienGiam ELSE 0 END), 0) AS storeDisc
  FROM LICH_SU_VOUCHER
  GROUP BY DON_HANGMaDonHang
) vu ON vu.DON_HANGMaDonHang = o.MaDonHang
SET
  o.TamTinhMonAn = IF(o.TamTinhMonAn = 0, COALESCE(ct.itemsSubtotal, o.TongTien), o.TamTinhMonAn),
  o.GiamGiaSan = IF(o.GiamGiaSan = 0, COALESCE(vu.platformDisc, 0), o.GiamGiaSan),
  o.GiamGiaCuaHang = IF(o.GiamGiaCuaHang = 0, COALESCE(vu.storeDisc, 0), o.GiamGiaCuaHang),
  o.TongGiamGia = COALESCE(vu.platformDisc, o.GiamGiaSan) + COALESCE(vu.storeDisc, o.GiamGiaCuaHang),
  o.ThucNhanCuaHang = GREATEST(
    0,
    IF(o.TamTinhMonAn = 0, COALESCE(ct.itemsSubtotal, o.TongTien), o.TamTinhMonAn)
      - COALESCE(vu.storeDisc, o.GiamGiaCuaHang)
      - o.PhiDichVu
  )
WHERE o.MaDonHang > 0;

-- ---------------------------------------------------------------------
-- 4. Bảng PHAN_BO_CHI_PHI_DON_HANG (đối soát theo từng cửa hàng trong đơn)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS PHAN_BO_CHI_PHI_DON_HANG (
  MaPhanBo          INT            NOT NULL AUTO_INCREMENT,
  DON_HANGMaDonHang INT            NOT NULL,
  CUA_HANGMaCuaHang INT            NOT NULL,
  DoanhThuMonAn     DECIMAL(19, 0) NOT NULL DEFAULT 0,
  GiamGiaCuaHang    DECIMAL(19, 0) NOT NULL DEFAULT 0,
  GiamGiaSan        DECIMAL(19, 0) NOT NULL DEFAULT 0,
  TongGiamGia       DECIMAL(19, 0) NOT NULL DEFAULT 0,
  PhiGiaoHang       DECIMAL(19, 0) NOT NULL DEFAULT 0,
  PhiDichVu         DECIMAL(19, 0) NOT NULL DEFAULT 0,
  KhachThanhToan    DECIMAL(19, 0) NOT NULL DEFAULT 0,
  ThucNhanCuaHang   DECIMAL(19, 0) NOT NULL DEFAULT 0,
  TrangThai         VARCHAR(20)    NOT NULL DEFAULT 'ACTIVE',
  NgayTao           DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  NgayCapNhat       DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (MaPhanBo),
  CONSTRAINT uq_phan_bo_don_cua_hang UNIQUE (DON_HANGMaDonHang, CUA_HANGMaCuaHang),
  INDEX idx_phan_bo_cua_hang_trang_thai (CUA_HANGMaCuaHang, TrangThai),
  CONSTRAINT fk_phan_bo_don_hang
    FOREIGN KEY (DON_HANGMaDonHang) REFERENCES DON_HANG (MaDonHang) ON DELETE CASCADE,
  CONSTRAINT fk_phan_bo_cua_hang
    FOREIGN KEY (CUA_HANGMaCuaHang) REFERENCES CUA_HANG (MaCuaHang)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
