-- =====================================================================
-- Migration: Hệ thống Đánh giá Món ăn & Cửa hàng (Customer - Seller - Admin)
-- Idempotent - chuẩn MySQL 8+ / 26.x (an toàn khi chạy nhiều lần)
-- =====================================================================

USE food_ordering;
SET NAMES utf8mb4;

-- ---------------------------------------------------------------------
-- 1. Mở rộng bảng DANH_GIA hiện có (tránh tạo bảng trùng lặp)
-- ---------------------------------------------------------------------
SET @sql_stmt = (
  SELECT IF(
    NOT EXISTS(
      SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'danh_gia' AND LOWER(COLUMN_NAME) = 'cua_hangmacuahang'
    ),
    'ALTER TABLE DANH_GIA ADD COLUMN CUA_HANGMaCuaHang INT NULL AFTER DON_HANGMaDonHang',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'danh_gia' AND LOWER(COLUMN_NAME) = 'chitiet_don_hangmachitiet'
    ),
    'ALTER TABLE DANH_GIA ADD COLUMN CHITIET_DON_HANGMaChiTiet INT NULL AFTER CUA_HANGMaCuaHang',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'danh_gia' AND LOWER(COLUMN_NAME) = 'nhannhanh'
    ),
    'ALTER TABLE DANH_GIA ADD COLUMN NhanNhanh TEXT NULL AFTER BinhLuan',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'danh_gia' AND LOWER(COLUMN_NAME) = 'trangthai'
    ),
    'ALTER TABLE DANH_GIA ADD COLUMN TrangThai VARCHAR(20) NOT NULL DEFAULT ''VISIBLE'' AFTER NhanNhanh',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'danh_gia' AND LOWER(COLUMN_NAME) = 'lydoan'
    ),
    'ALTER TABLE DANH_GIA ADD COLUMN LyDoAn VARCHAR(255) NULL AFTER TrangThai',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'danh_gia' AND LOWER(COLUMN_NAME) = 'ngaycapnhat'
    ),
    'ALTER TABLE DANH_GIA ADD COLUMN NgayCapNhat DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER NgayDanhGia',
    'SELECT 1'
  )
);
PREPARE stmt_exec FROM @sql_stmt;
EXECUTE stmt_exec;
DEALLOCATE PREPARE stmt_exec;

-- Backfill CUA_HANGMaCuaHang & CHITIET_DON_HANGMaChiTiet từ dữ liệu hiện có
UPDATE DANH_GIA r
JOIN DON_HANG o ON o.MaDonHang = r.DON_HANGMaDonHang
LEFT JOIN CHITIET_DON_HANG ct
  ON ct.DON_HANGMaDonHang = r.DON_HANGMaDonHang
  AND ct.MON_ANMaMonAn = r.MON_ANMaMonAn
SET
  r.CUA_HANGMaCuaHang = COALESCE(r.CUA_HANGMaCuaHang, o.CUA_HANGMaCuaHang),
  r.CHITIET_DON_HANGMaChiTiet = COALESCE(r.CHITIET_DON_HANGMaChiTiet, ct.MaChiTietDonHang)
WHERE r.MaDanhGia > 0;

-- Index & Unique cho DANH_GIA
SET @sql_stmt = (
  SELECT IF(
    NOT EXISTS(
      SELECT 1 FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'danh_gia' AND LOWER(INDEX_NAME) = 'idx_danh_gia_cua_hang_tt'
    ),
    'CREATE INDEX idx_danh_gia_cua_hang_tt ON DANH_GIA (CUA_HANGMaCuaHang, TrangThai, NgayDanhGia)',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'danh_gia' AND LOWER(INDEX_NAME) = 'idx_danh_gia_mon_tt'
    ),
    'CREATE INDEX idx_danh_gia_mon_tt ON DANH_GIA (MON_ANMaMonAn, TrangThai, NgayDanhGia)',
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
      WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'danh_gia' AND LOWER(INDEX_NAME) = 'uq_danh_gia_order_item'
    ),
    'ALTER TABLE DANH_GIA ADD CONSTRAINT uq_danh_gia_order_item UNIQUE (CHITIET_DON_HANGMaChiTiet)',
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
      WHERE CONSTRAINT_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'danh_gia' AND LOWER(CONSTRAINT_NAME) = 'fk_danh_gia_cua_hang'
    ),
    'ALTER TABLE DANH_GIA ADD CONSTRAINT fk_danh_gia_cua_hang FOREIGN KEY (CUA_HANGMaCuaHang) REFERENCES CUA_HANG (MaCuaHang)',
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
      WHERE CONSTRAINT_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'danh_gia' AND LOWER(CONSTRAINT_NAME) = 'fk_danh_gia_chi_tiet'
    ),
    'ALTER TABLE DANH_GIA ADD CONSTRAINT fk_danh_gia_chi_tiet FOREIGN KEY (CHITIET_DON_HANGMaChiTiet) REFERENCES CHITIET_DON_HANG (MaChiTietDonHang)',
    'SELECT 1'
  )
);
PREPARE stmt_exec FROM @sql_stmt;
EXECUTE stmt_exec;
DEALLOCATE PREPARE stmt_exec;

-- ---------------------------------------------------------------------
-- 2. HINH_ANH_DANH_GIA (ReviewImage)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS HINH_ANH_DANH_GIA (
  MaHinhAnh         INT          NOT NULL AUTO_INCREMENT,
  DANH_GIAMaDanhGia INT          NOT NULL,
  DuongDanAnh       VARCHAR(500) NOT NULL,
  NgayTao           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (MaHinhAnh),
  INDEX idx_hinh_anh_danh_gia (DANH_GIAMaDanhGia),
  CONSTRAINT fk_hinh_anh_danh_gia
    FOREIGN KEY (DANH_GIAMaDanhGia) REFERENCES DANH_GIA (MaDanhGia) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 3. DANH_GIA_CUA_HANG (StoreReview)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS DANH_GIA_CUA_HANG (
  MaDanhGiaCuaHang     INT           NOT NULL AUTO_INCREMENT,
  KHACH_HANGMaKhachHang INT          NOT NULL,
  DON_HANGMaDonHang    INT           NOT NULL,
  CUA_HANGMaCuaHang    INT           NOT NULL,
  DiemChatLuongMon     INT           NULL,
  DiemPhucVu           INT           NULL,
  DiemThoiGianChuanBi  INT           NULL,
  DiemDongGoi          INT           NULL,
  DiemDungMoTa         INT           NULL,
  DiemTongThe          DECIMAL(3, 2) NOT NULL,
  BinhLuan             VARCHAR(1000) NULL,
  TrangThai            VARCHAR(20)   NOT NULL DEFAULT 'VISIBLE',
  LyDoAn               VARCHAR(255)  NULL,
  NgayDanhGia          DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  NgayCapNhat          DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (MaDanhGiaCuaHang),
  CONSTRAINT uq_danh_gia_cua_hang_don UNIQUE (DON_HANGMaDonHang, CUA_HANGMaCuaHang),
  INDEX idx_dgch_cua_hang_tt (CUA_HANGMaCuaHang, TrangThai, NgayDanhGia),
  INDEX idx_dgch_khach (KHACH_HANGMaKhachHang),
  CONSTRAINT fk_dgch_khach
    FOREIGN KEY (KHACH_HANGMaKhachHang) REFERENCES KHACH_HANG (MaKhachHang),
  CONSTRAINT fk_dgch_don_hang
    FOREIGN KEY (DON_HANGMaDonHang) REFERENCES DON_HANG (MaDonHang),
  CONSTRAINT fk_dgch_cua_hang
    FOREIGN KEY (CUA_HANGMaCuaHang) REFERENCES CUA_HANG (MaCuaHang)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 4. PHAN_HOI_DANH_GIA (ReviewReply - Seller phản hồi đánh giá món hoặc cửa hàng)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS PHAN_HOI_DANH_GIA (
  MaPhanHoi                  INT           NOT NULL AUTO_INCREMENT,
  DANH_GIAMaDanhGia          INT           NULL,
  DANH_GIA_CUA_HANGMaDanhGia INT           NULL,
  NGUOI_BANMaNguoiBan        INT           NOT NULL,
  CUA_HANGMaCuaHang          INT           NOT NULL,
  NoiDung                    VARCHAR(1000) NOT NULL,
  NgayTao                    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  NgayCapNhat                DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (MaPhanHoi),
  CONSTRAINT uq_phan_hoi_dish_review UNIQUE (DANH_GIAMaDanhGia),
  CONSTRAINT uq_phan_hoi_store_review UNIQUE (DANH_GIA_CUA_HANGMaDanhGia),
  INDEX idx_phan_hoi_cua_hang (CUA_HANGMaCuaHang),
  INDEX idx_phan_hoi_nguoi_ban (NGUOI_BANMaNguoiBan),
  CONSTRAINT fk_phan_hoi_dish_review
    FOREIGN KEY (DANH_GIAMaDanhGia) REFERENCES DANH_GIA (MaDanhGia) ON DELETE CASCADE,
  CONSTRAINT fk_phan_hoi_store_review
    FOREIGN KEY (DANH_GIA_CUA_HANGMaDanhGia) REFERENCES DANH_GIA_CUA_HANG (MaDanhGiaCuaHang) ON DELETE CASCADE,
  CONSTRAINT fk_phan_hoi_nguoi_ban
    FOREIGN KEY (NGUOI_BANMaNguoiBan) REFERENCES NGUOI_BAN (MaNguoiBan),
  CONSTRAINT fk_phan_hoi_cua_hang
    FOREIGN KEY (CUA_HANGMaCuaHang) REFERENCES CUA_HANG (MaCuaHang)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 5. BAO_CAO_DANH_GIA (ReviewReport)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS BAO_CAO_DANH_GIA (
  MaBaoCao                   INT          NOT NULL AUTO_INCREMENT,
  DANH_GIAMaDanhGia          INT          NULL,
  DANH_GIA_CUA_HANGMaDanhGia INT          NULL,
  TAI_KHOANMaNguoiBaoCao     INT          NOT NULL,
  VaiTroBaoCao               VARCHAR(20)  NOT NULL,
  LyDo                       VARCHAR(60)  NOT NULL,
  MoTa                       VARCHAR(500) NULL,
  TrangThai                  VARCHAR(20)  NOT NULL DEFAULT 'PENDING',
  GhiChuAdmin                VARCHAR(500) NULL,
  NguoiXuLyId                INT          NULL,
  NgayTao                    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  NgayCapNhat                DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (MaBaoCao),
  INDEX idx_bao_cao_trang_thai (TrangThai, NgayTao),
  INDEX idx_bao_cao_dish_review (DANH_GIAMaDanhGia),
  INDEX idx_bao_cao_store_review (DANH_GIA_CUA_HANGMaDanhGia),
  CONSTRAINT fk_bao_cao_dish_review
    FOREIGN KEY (DANH_GIAMaDanhGia) REFERENCES DANH_GIA (MaDanhGia) ON DELETE CASCADE,
  CONSTRAINT fk_bao_cao_store_review
    FOREIGN KEY (DANH_GIA_CUA_HANGMaDanhGia) REFERENCES DANH_GIA_CUA_HANG (MaDanhGiaCuaHang) ON DELETE CASCADE,
  CONSTRAINT fk_bao_cao_nguoi_bao_cao
    FOREIGN KEY (TAI_KHOANMaNguoiBaoCao) REFERENCES TAI_KHOAN (MaTaiKhoan)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 6. LICH_SU_KIEM_DUYET_DANH_GIA (ReviewModerationLog)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS LICH_SU_KIEM_DUYET_DANH_GIA (
  MaLog                      INT          NOT NULL AUTO_INCREMENT,
  DANH_GIAMaDanhGia          INT          NULL,
  DANH_GIA_CUA_HANGMaDanhGia INT          NULL,
  TAI_KHOANMaAdmin           INT          NOT NULL,
  HanhDong                   VARCHAR(30)  NOT NULL,
  LyDo                       VARCHAR(500) NOT NULL,
  NgayTao                    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (MaLog),
  INDEX idx_mod_log_dish_review (DANH_GIAMaDanhGia, NgayTao),
  INDEX idx_mod_log_store_review (DANH_GIA_CUA_HANGMaDanhGia, NgayTao),
  CONSTRAINT fk_mod_log_dish_review
    FOREIGN KEY (DANH_GIAMaDanhGia) REFERENCES DANH_GIA (MaDanhGia) ON DELETE CASCADE,
  CONSTRAINT fk_mod_log_store_review
    FOREIGN KEY (DANH_GIA_CUA_HANGMaDanhGia) REFERENCES DANH_GIA_CUA_HANG (MaDanhGiaCuaHang) ON DELETE CASCADE,
  CONSTRAINT fk_mod_log_admin
    FOREIGN KEY (TAI_KHOANMaAdmin) REFERENCES TAI_KHOAN (MaTaiKhoan)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
