-- =====================================================================
-- Bổ sung module Khuyến mãi & Voucher cho hệ thống FoodOrder VN
-- Chạy an toàn trên database hiện có (không làm mất dữ liệu cũ)
-- =====================================================================

USE food_ordering;
SET NAMES utf8mb4;

-- ---------------------------------------------------------------------
-- 14. KHUYEN_MAI  (Chương trình ưu đãi / khuyến mãi)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS KHUYEN_MAI (
  MaKhuyenMai       INT            NOT NULL AUTO_INCREMENT,
  TenChuongTrinh    VARCHAR(150)   NOT NULL,
  MoTa              TEXT           NULL,
  LoaiKhuyenMai     VARCHAR(30)    NOT NULL DEFAULT 'PERCENTAGE',
  HinhThucGiam      VARCHAR(20)    NOT NULL DEFAULT 'PERCENT',
  GiaTriGiam        DECIMAL(19, 0) NOT NULL,
  GiamToiDa         DECIMAL(19, 0) NULL,
  DonToiThieu       DECIMAL(19, 0) NOT NULL DEFAULT 0,
  NgayBatDau        DATETIME       NOT NULL,
  NgayKetThuc       DATETIME       NOT NULL,
  GioiHanLuot       INT            NULL,
  SoLuotDaDung      INT            NOT NULL DEFAULT 0,
  TrangThai         VARCHAR(30)    NOT NULL DEFAULT 'ACTIVE',
  CUA_HANGMaCuaHang INT            NULL,
  MON_ANMaMonAn     INT            NULL,
  DieuKienApDung    VARCHAR(500)   NULL,
  NgayTao           DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (MaKhuyenMai),
  INDEX idx_khuyen_mai_trang_thai (TrangThai),
  INDEX idx_khuyen_mai_loai (LoaiKhuyenMai),
  INDEX idx_khuyen_mai_thoi_gian (NgayBatDau, NgayKetThuc),
  INDEX fk_khuyen_mai_cua_hang (CUA_HANGMaCuaHang),
  INDEX fk_khuyen_mai_mon_an (MON_ANMaMonAn),
  CONSTRAINT fk_khuyen_mai_cua_hang
    FOREIGN KEY (CUA_HANGMaCuaHang) REFERENCES CUA_HANG (MaCuaHang),
  CONSTRAINT fk_khuyen_mai_mon_an
    FOREIGN KEY (MON_ANMaMonAn) REFERENCES MON_AN (MaMonAn)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 15. MA_GIAM_GIA  (Mã voucher thuộc một chương trình khuyến mãi)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS MA_GIAM_GIA (
  MaVoucherId           INT          NOT NULL AUTO_INCREMENT,
  KHUYEN_MAIMaKhuyenMai INT          NOT NULL,
  MaCode                VARCHAR(50)  NOT NULL,
  GioiHanLuot           INT          NULL,
  SoLuotDaDung          INT          NOT NULL DEFAULT 0,
  GioiHanMoiKhach       INT          NOT NULL DEFAULT 1,
  TrangThai             VARCHAR(30)  NOT NULL DEFAULT 'ACTIVE',
  NgayTao               DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (MaVoucherId),
  CONSTRAINT uq_ma_giam_gia_code UNIQUE (MaCode),
  INDEX fk_voucher_khuyen_mai (KHUYEN_MAIMaKhuyenMai),
  INDEX idx_voucher_trang_thai (TrangThai),
  CONSTRAINT fk_voucher_khuyen_mai
    FOREIGN KEY (KHUYEN_MAIMaKhuyenMai) REFERENCES KHUYEN_MAI (MaKhuyenMai) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 16. VOUCHER_KHACH_HANG  (Ví voucher đã lưu của từng khách hàng)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS VOUCHER_KHACH_HANG (
  MaVoucherKhachHang    INT         NOT NULL AUTO_INCREMENT,
  KHACH_HANGMaKhachHang INT         NOT NULL,
  MA_GIAM_GIAMaVoucherId INT        NOT NULL,
  NgayLuu               DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  NgaySuDung            DATETIME    NULL,
  TrangThai             VARCHAR(30) NOT NULL DEFAULT 'SAVED',
  PRIMARY KEY (MaVoucherKhachHang),
  CONSTRAINT uq_khach_voucher UNIQUE (KHACH_HANGMaKhachHang, MA_GIAM_GIAMaVoucherId),
  INDEX fk_user_voucher_voucher (MA_GIAM_GIAMaVoucherId),
  CONSTRAINT fk_user_voucher_khach
    FOREIGN KEY (KHACH_HANGMaKhachHang) REFERENCES KHACH_HANG (MaKhachHang),
  CONSTRAINT fk_user_voucher_voucher
    FOREIGN KEY (MA_GIAM_GIAMaVoucherId) REFERENCES MA_GIAM_GIA (MaVoucherId) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 17. LICH_SU_VOUCHER  (Lịch sử áp dụng voucher cho đơn hàng & hoàn lượt khi hủy)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS LICH_SU_VOUCHER (
  MaLichSuVoucher        INT            NOT NULL AUTO_INCREMENT,
  KHACH_HANGMaKhachHang  INT            NOT NULL,
  MA_GIAM_GIAMaVoucherId INT            NOT NULL,
  DON_HANGMaDonHang      INT            NOT NULL,
  SoTienGiam             DECIMAL(19, 0) NOT NULL DEFAULT 0,
  TrangThai              VARCHAR(30)    NOT NULL DEFAULT 'APPLIED',
  NgaySuDung             DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  NgayHoanLuot           DATETIME       NULL,
  PRIMARY KEY (MaLichSuVoucher),
  CONSTRAINT uq_lich_su_voucher_don UNIQUE (DON_HANGMaDonHang),
  INDEX fk_usage_khach (KHACH_HANGMaKhachHang),
  INDEX fk_usage_voucher (MA_GIAM_GIAMaVoucherId),
  CONSTRAINT fk_usage_khach
    FOREIGN KEY (KHACH_HANGMaKhachHang) REFERENCES KHACH_HANG (MaKhachHang),
  CONSTRAINT fk_usage_voucher
    FOREIGN KEY (MA_GIAM_GIAMaVoucherId) REFERENCES MA_GIAM_GIA (MaVoucherId),
  CONSTRAINT fk_usage_don_hang
    FOREIGN KEY (DON_HANGMaDonHang) REFERENCES DON_HANG (MaDonHang)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Dữ liệu mẫu khởi tạo (chỉ chèn khi chưa tồn tại mã)
-- ---------------------------------------------------------------------
INSERT INTO KHUYEN_MAI (
  MaKhuyenMai, TenChuongTrinh, MoTa, LoaiKhuyenMai, HinhThucGiam, GiaTriGiam,
  GiamToiDa, DonToiThieu, NgayBatDau, NgayKetThuc, GioiHanLuot, SoLuotDaDung,
  TrangThai, CUA_HANGMaCuaHang, MON_ANMaMonAn, DieuKienApDung
) VALUES
  (1, 'Siêu hội giảm đến 50% mọi đơn ngon', 'Giảm 50% cho đơn từ 60.000đ trên toàn hệ thống FoodOrder VN.', 'PERCENTAGE', 'PERCENT', 50, 40000, 60000, DATE_SUB(NOW(), INTERVAL 7 DAY), DATE_ADD(NOW(), INTERVAL 30 DAY), 500, 18, 'ACTIVE', NULL, NULL, 'Áp dụng cho tất cả nhà hàng đang mở cửa. Mỗi tài khoản tối đa 2 lượt.'),
  (2, 'Giảm ngay 25.000đ đơn từ 90.000đ', 'Ưu đãi trừ tiền trực tiếp cho bữa trưa và bữa tối tiết kiệm.', 'FIXED_AMOUNT', 'FIXED', 25000, 25000, 90000, DATE_SUB(NOW(), INTERVAL 5 DAY), DATE_ADD(NOW(), INTERVAL 20 DAY), 300, 12, 'ACTIVE', NULL, NULL, 'Áp dụng thanh toán COD và VietQR SePay.'),
  (3, 'Miễn phí giao hàng toàn thành phố', 'Hỗ trợ đến 20.000đ chi phí vận chuyển cho đơn từ 50.000đ.', 'FREE_SHIPPING', 'SHIPPING', 20000, 20000, 50000, DATE_SUB(NOW(), INTERVAL 3 DAY), DATE_ADD(NOW(), INTERVAL 15 DAY), 1000, 44, 'ACTIVE', NULL, NULL, 'Áp dụng tự động cho đơn đạt ngưỡng tối thiểu.'),
  (4, 'Chào bạn mới - Giảm 40.000đ đơn đầu tiên', 'Dành riêng cho khách hàng lần đầu đặt món tại FoodOrder VN.', 'NEW_USER', 'FIXED', 40000, 40000, 80000, DATE_SUB(NOW(), INTERVAL 10 DAY), DATE_ADD(NOW(), INTERVAL 60 DAY), 400, 25, 'ACTIVE', NULL, NULL, 'Chỉ áp dụng cho tài khoản chưa phát sinh đơn hàng hợp lệ trước đó.'),
  (5, 'Ưu đãi riêng Cơm Tấm Cô Ba - Giảm 20%', 'Giảm 20% tối đa 30.000đ khi đặt món tại Cơm Tấm Cô Ba.', 'PERCENTAGE', 'PERCENT', 20, 30000, 70000, DATE_SUB(NOW(), INTERVAL 2 DAY), DATE_ADD(NOW(), INTERVAL 14 DAY), 200, 9, 'ACTIVE', 1, NULL, 'Chỉ áp dụng tại nhà hàng Cơm Tấm Cô Ba.'),
  (6, 'Combo Phở & Trà Sữa siêu hời - Giảm 35.000đ', 'Giảm 35.000đ cho đơn combo từ 120.000đ tại Phở Gia Truyền & Trà Sữa.', 'COMBO_DISCOUNT', 'FIXED', 35000, 35000, 120000, DATE_SUB(NOW(), INTERVAL 1 DAY), DATE_ADD(NOW(), INTERVAL 2 DAY), 150, 16, 'ACTIVE', 2, NULL, 'Áp dụng tại Phở Gia Truyền & Trà Sữa. Sắp kết thúc!'),
  (7, 'Thưởng thức Cơm tấm sườn nướng giảm 15.000đ', 'Ưu đãi riêng cho món Cơm tấm sườn nướng tại Cơm Tấm Cô Ba.', 'DISH_DISCOUNT', 'FIXED', 15000, 15000, 45000, DATE_SUB(NOW(), INTERVAL 1 DAY), DATE_ADD(NOW(), INTERVAL 3 DAY), 100, 11, 'ACTIVE', 1, 1, 'Giỏ hàng phải có món Cơm tấm sườn nướng.')
ON DUPLICATE KEY UPDATE TenChuongTrinh = VALUES(TenChuongTrinh);

INSERT INTO MA_GIAM_GIA (
  MaVoucherId, KHUYEN_MAIMaKhuyenMai, MaCode, GioiHanLuot, SoLuotDaDung, GioiHanMoiKhach, TrangThai
) VALUES
  (1, 1, 'FOOD50', 500, 18, 2, 'ACTIVE'),
  (2, 2, 'GIAM25K', 300, 12, 2, 'ACTIVE'),
  (3, 3, 'FREESHIP20', 1000, 44, 3, 'ACTIVE'),
  (4, 4, 'NEWUSER40', 400, 25, 1, 'ACTIVE'),
  (5, 5, 'COMTAM20', 200, 9, 2, 'ACTIVE'),
  (6, 6, 'COMBOPHO35', 150, 16, 2, 'ACTIVE'),
  (7, 7, 'SUONNUONG15', 100, 11, 2, 'ACTIVE')
ON DUPLICATE KEY UPDATE MaCode = VALUES(MaCode);
