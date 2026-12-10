-- =====================================================================
-- Bổ sung bảng Món ăn yêu thích theo từng tài khoản khách hàng
-- Chạy an toàn trên database hiện có (không làm mất dữ liệu cũ)
-- =====================================================================

USE food_ordering;
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS MON_AN_YEU_THICH (
  MaMonYeuThich         INT         NOT NULL AUTO_INCREMENT,
  KHACH_HANGMaKhachHang INT         NOT NULL,
  MON_ANMaMonAn         INT         NOT NULL,
  NgayYeuThich          DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (MaMonYeuThich),
  CONSTRAINT uq_mon_yeu_thich_khach_mon UNIQUE (KHACH_HANGMaKhachHang, MON_ANMaMonAn),
  INDEX idx_mon_yeu_thich_khach_ngay (KHACH_HANGMaKhachHang, NgayYeuThich),
  INDEX fk_mon_yeu_thich_mon_an (MON_ANMaMonAn),
  CONSTRAINT fk_mon_yeu_thich_khach
    FOREIGN KEY (KHACH_HANGMaKhachHang) REFERENCES KHACH_HANG (MaKhachHang) ON DELETE CASCADE,
  CONSTRAINT fk_mon_yeu_thich_mon_an
    FOREIGN KEY (MON_ANMaMonAn) REFERENCES MON_AN (MaMonAn) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
