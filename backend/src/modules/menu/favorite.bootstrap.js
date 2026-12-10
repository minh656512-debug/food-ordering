import prisma from "../../config/prisma.js";

let initialized = false;
let initPromise = null;

const CREATE_FAVORITE_TABLE_SQL = `CREATE TABLE IF NOT EXISTS MON_AN_YEU_THICH (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

export const ensureFavoriteDishTable = async () => {
  if (initialized) return;
  if (typeof prisma?.$executeRawUnsafe !== "function") {
    initialized = true;
    return;
  }
  if (initPromise) return initPromise;

  initPromise = (async () => {
    await prisma.$executeRawUnsafe(CREATE_FAVORITE_TABLE_SQL);
    initialized = true;
  })().finally(() => {
    initPromise = null;
  });

  return initPromise;
};
