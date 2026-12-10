import prisma from "../../config/prisma.js";

let initialized = false;
let initPromise = null;

const CREATE_TABLES_SQL = [
  `CREATE TABLE IF NOT EXISTS KHUYEN_MAI (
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
    NguonTaiTro       VARCHAR(20)    NOT NULL DEFAULT 'PLATFORM',
    NguoiTaoId        INT            NULL,
    VaiTroNguoiTao    VARCHAR(20)    NOT NULL DEFAULT 'ADMIN',
    PhamViApDung      VARCHAR(30)    NOT NULL DEFAULT 'ALL_PLATFORM',
    DanhSachCuaHang   TEXT           NULL,
    DanhSachDanhMuc   TEXT           NULL,
    DanhSachMonAn     TEXT           NULL,
    HinhAnhBanner     VARCHAR(500)   NULL,
    NgayTao           DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    NgayCapNhat       DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (MaKhuyenMai),
    INDEX idx_khuyen_mai_trang_thai (TrangThai),
    INDEX idx_khuyen_mai_loai (LoaiKhuyenMai),
    INDEX idx_khuyen_mai_thoi_gian (NgayBatDau, NgayKetThuc),
    INDEX fk_khuyen_mai_cua_hang (CUA_HANGMaCuaHang),
    INDEX fk_khuyen_mai_mon_an (MON_ANMaMonAn),
    INDEX idx_khuyen_mai_nguon_tai_tro (NguonTaiTro),
    INDEX idx_khuyen_mai_nguon_cua_hang (NguonTaiTro, CUA_HANGMaCuaHang),
    CONSTRAINT fk_khuyen_mai_cua_hang
      FOREIGN KEY (CUA_HANGMaCuaHang) REFERENCES CUA_HANG (MaCuaHang),
    CONSTRAINT fk_khuyen_mai_mon_an
      FOREIGN KEY (MON_ANMaMonAn) REFERENCES MON_AN (MaMonAn)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS MA_GIAM_GIA (
    MaVoucherId            INT          NOT NULL AUTO_INCREMENT,
    KHUYEN_MAIMaKhuyenMai  INT          NOT NULL,
    MaCode                 VARCHAR(50)  NOT NULL,
    GioiHanLuot            INT          NULL,
    SoLuotDaDung           INT          NOT NULL DEFAULT 0,
    GioiHanMoiKhach        INT          NOT NULL DEFAULT 1,
    TrangThai              VARCHAR(30)  NOT NULL DEFAULT 'ACTIVE',
    NgayTao                DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (MaVoucherId),
    CONSTRAINT uq_ma_giam_gia_code UNIQUE (MaCode),
    INDEX fk_voucher_khuyen_mai (KHUYEN_MAIMaKhuyenMai),
    INDEX idx_voucher_trang_thai (TrangThai),
    CONSTRAINT fk_voucher_khuyen_mai
      FOREIGN KEY (KHUYEN_MAIMaKhuyenMai) REFERENCES KHUYEN_MAI (MaKhuyenMai) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS VOUCHER_KHACH_HANG (
    MaVoucherKhachHang     INT         NOT NULL AUTO_INCREMENT,
    KHACH_HANGMaKhachHang  INT         NOT NULL,
    MA_GIAM_GIAMaVoucherId INT         NOT NULL,
    NgayLuu                DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    NgaySuDung             DATETIME    NULL,
    TrangThai              VARCHAR(30) NOT NULL DEFAULT 'SAVED',
    PRIMARY KEY (MaVoucherKhachHang),
    CONSTRAINT uq_khach_voucher UNIQUE (KHACH_HANGMaKhachHang, MA_GIAM_GIAMaVoucherId),
    INDEX fk_user_voucher_voucher (MA_GIAM_GIAMaVoucherId),
    CONSTRAINT fk_user_voucher_khach
      FOREIGN KEY (KHACH_HANGMaKhachHang) REFERENCES KHACH_HANG (MaKhachHang),
    CONSTRAINT fk_user_voucher_voucher
      FOREIGN KEY (MA_GIAM_GIAMaVoucherId) REFERENCES MA_GIAM_GIA (MaVoucherId) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS LICH_SU_VOUCHER (
    MaLichSuVoucher        INT            NOT NULL AUTO_INCREMENT,
    KHACH_HANGMaKhachHang  INT            NOT NULL,
    MA_GIAM_GIAMaVoucherId INT            NOT NULL,
    DON_HANGMaDonHang      INT            NOT NULL,
    CUA_HANGMaCuaHang      INT            NULL,
    NguonTaiTro            VARCHAR(20)    NOT NULL DEFAULT 'PLATFORM',
    MaCodeLucDat           VARCHAR(50)    NULL,
    KHUYEN_MAIMaKhuyenMai  INT            NULL,
    TenChuongTrinhLucDat   VARCHAR(150)   NULL,
    HinhThucGiamLucDat     VARCHAR(20)    NULL,
    GiaTriGiamLucDat       DECIMAL(19, 0) NULL,
    TamTinhDonHang         DECIMAL(19, 0) NOT NULL DEFAULT 0,
    SoTienGiam             DECIMAL(19, 0) NOT NULL DEFAULT 0,
    TrangThai              VARCHAR(30)    NOT NULL DEFAULT 'APPLIED',
    NgaySuDung             DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    NgayHoanLuot           DATETIME       NULL,
    PRIMARY KEY (MaLichSuVoucher),
    CONSTRAINT uq_lich_su_voucher_don_nguon_shop UNIQUE (DON_HANGMaDonHang, NguonTaiTro, CUA_HANGMaCuaHang),
    CONSTRAINT uq_lich_su_voucher_don_voucher UNIQUE (DON_HANGMaDonHang, MA_GIAM_GIAMaVoucherId),
    INDEX idx_usage_don_hang (DON_HANGMaDonHang),
    INDEX fk_usage_khach (KHACH_HANGMaKhachHang),
    INDEX fk_usage_voucher (MA_GIAM_GIAMaVoucherId),
    INDEX idx_usage_cua_hang (CUA_HANGMaCuaHang),
    INDEX idx_usage_nguon_trang_thai (NguonTaiTro, TrangThai, NgaySuDung),
    CONSTRAINT fk_usage_khach
      FOREIGN KEY (KHACH_HANGMaKhachHang) REFERENCES KHACH_HANG (MaKhachHang),
    CONSTRAINT fk_usage_voucher
      FOREIGN KEY (MA_GIAM_GIAMaVoucherId) REFERENCES MA_GIAM_GIA (MaVoucherId),
    CONSTRAINT fk_usage_don_hang
      FOREIGN KEY (DON_HANGMaDonHang) REFERENCES DON_HANG (MaDonHang),
    CONSTRAINT fk_usage_cua_hang
      FOREIGN KEY (CUA_HANGMaCuaHang) REFERENCES CUA_HANG (MaCuaHang)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS PHAN_BO_CHI_PHI_DON_HANG (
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
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
];

const tryExecute = async (sql) => {
  try {
    await prisma.$executeRawUnsafe(sql);
  } catch {
    // Bỏ qua nếu cột/index đã tồn tại hoặc môi trường mock
  }
};

const ensureDualVoucherColumns = async () => {
  const alterStatements = [
    "ALTER TABLE KHUYEN_MAI ADD COLUMN NguonTaiTro VARCHAR(20) NOT NULL DEFAULT 'PLATFORM'",
    "ALTER TABLE KHUYEN_MAI ADD COLUMN NguoiTaoId INT NULL",
    "ALTER TABLE KHUYEN_MAI ADD COLUMN VaiTroNguoiTao VARCHAR(20) NOT NULL DEFAULT 'ADMIN'",
    "ALTER TABLE KHUYEN_MAI ADD COLUMN PhamViApDung VARCHAR(30) NOT NULL DEFAULT 'ALL_PLATFORM'",
    "ALTER TABLE KHUYEN_MAI ADD COLUMN DanhSachCuaHang TEXT NULL",
    "ALTER TABLE KHUYEN_MAI ADD COLUMN DanhSachDanhMuc TEXT NULL",
    "ALTER TABLE KHUYEN_MAI ADD COLUMN DanhSachMonAn TEXT NULL",
    "ALTER TABLE KHUYEN_MAI ADD COLUMN HinhAnhBanner VARCHAR(500) NULL",
    "ALTER TABLE KHUYEN_MAI ADD COLUMN NgayCapNhat DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP",
    "CREATE INDEX idx_khuyen_mai_nguon_tai_tro ON KHUYEN_MAI (NguonTaiTro)",
    "CREATE INDEX idx_khuyen_mai_nguon_cua_hang ON KHUYEN_MAI (NguonTaiTro, CUA_HANGMaCuaHang)",

    "ALTER TABLE LICH_SU_VOUCHER ADD COLUMN CUA_HANGMaCuaHang INT NULL",
    "ALTER TABLE LICH_SU_VOUCHER ADD COLUMN NguonTaiTro VARCHAR(20) NOT NULL DEFAULT 'PLATFORM'",
    "ALTER TABLE LICH_SU_VOUCHER ADD COLUMN MaCodeLucDat VARCHAR(50) NULL",
    "ALTER TABLE LICH_SU_VOUCHER ADD COLUMN KHUYEN_MAIMaKhuyenMai INT NULL",
    "ALTER TABLE LICH_SU_VOUCHER ADD COLUMN TenChuongTrinhLucDat VARCHAR(150) NULL",
    "ALTER TABLE LICH_SU_VOUCHER ADD COLUMN HinhThucGiamLucDat VARCHAR(20) NULL",
    "ALTER TABLE LICH_SU_VOUCHER ADD COLUMN GiaTriGiamLucDat DECIMAL(19, 0) NULL",
    "ALTER TABLE LICH_SU_VOUCHER ADD COLUMN TamTinhDonHang DECIMAL(19, 0) NOT NULL DEFAULT 0",
    // Tạo index thường trên DON_HANGMaDonHang TRƯỚC khi xóa uq_lich_su_voucher_don để không lỗi FK
    "CREATE INDEX idx_usage_don_hang ON LICH_SU_VOUCHER (DON_HANGMaDonHang)",
    "CREATE INDEX idx_usage_cua_hang ON LICH_SU_VOUCHER (CUA_HANGMaCuaHang)",
    "CREATE INDEX idx_usage_nguon_trang_thai ON LICH_SU_VOUCHER (NguonTaiTro, TrangThai, NgaySuDung)",
    "ALTER TABLE LICH_SU_VOUCHER DROP INDEX uq_lich_su_voucher_don",
    "ALTER TABLE LICH_SU_VOUCHER ADD CONSTRAINT uq_lich_su_voucher_don_nguon_shop UNIQUE (DON_HANGMaDonHang, NguonTaiTro, CUA_HANGMaCuaHang)",
    "ALTER TABLE LICH_SU_VOUCHER ADD CONSTRAINT uq_lich_su_voucher_don_voucher UNIQUE (DON_HANGMaDonHang, MA_GIAM_GIAMaVoucherId)",

    "ALTER TABLE DON_HANG ADD COLUMN TamTinhMonAn DECIMAL(19, 0) NOT NULL DEFAULT 0",
    "ALTER TABLE DON_HANG ADD COLUMN PhiGiaoHang DECIMAL(19, 0) NOT NULL DEFAULT 0",
    "ALTER TABLE DON_HANG ADD COLUMN GiamGiaSan DECIMAL(19, 0) NOT NULL DEFAULT 0",
    "ALTER TABLE DON_HANG ADD COLUMN GiamGiaCuaHang DECIMAL(19, 0) NOT NULL DEFAULT 0",
    "ALTER TABLE DON_HANG ADD COLUMN TongGiamGia DECIMAL(19, 0) NOT NULL DEFAULT 0",
    "ALTER TABLE DON_HANG ADD COLUMN PhiDichVu DECIMAL(19, 0) NOT NULL DEFAULT 0",
    "ALTER TABLE DON_HANG ADD COLUMN ThucNhanCuaHang DECIMAL(19, 0) NOT NULL DEFAULT 0"
  ];

  for (const sql of alterStatements) {
    await tryExecute(sql);
  }

  // Backfill nguồn tài trợ cho các khuyến mãi cũ nếu cần
  await tryExecute(
    `UPDATE KHUYEN_MAI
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
       )`
  );

  await tryExecute(
    `UPDATE LICH_SU_VOUCHER u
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
       u.TamTinhDonHang = IF(u.TamTinhDonHang = 0, o.TongTien + u.SoTienGiam, u.TamTinhDonHang)`
  );
};

const addDays = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

const ensureSampleDualVoucher = async ({ code, promoData, perUserLimit }) => {
  if (
    typeof prisma?.voucher?.findUnique !== "function" ||
    typeof prisma?.promotion?.create !== "function"
  ) {
    return;
  }
  const existing = await prisma.voucher.findUnique({ where: { code } }).catch(() => null);
  if (existing) return;

  await prisma.promotion.create({
    data: {
      ...promoData,
      vouchers: {
        create: {
          code,
          usageLimit: promoData.usageLimit,
          usedCount: promoData.usedCount ?? 0,
          perUserLimit: perUserLimit ?? 2,
          status: "ACTIVE"
        }
      }
    }
  }).catch(() => {});
};

const seedInitialPromotions = async () => {
  if (typeof prisma?.promotion?.count !== "function") return;
  const existingCount = await prisma.promotion.count();

  const [openShops, sampleDishes] = await Promise.all([
    typeof prisma?.shop?.findMany === "function"
      ? prisma.shop.findMany({
          where: { status: "OPEN" },
          orderBy: { id: "asc" },
          take: 2
        })
      : Promise.resolve([]),
    typeof prisma?.dish?.findMany === "function"
      ? prisma.dish.findMany({
          where: { status: "AVAILABLE", shop: { status: "OPEN" } },
          orderBy: { id: "asc" },
          take: 2
        })
      : Promise.resolve([])
  ]);

  const shop1 = openShops[0] || null;
  const shop2 = openShops[1] || openShops[0] || null;
  const dish1 = sampleDishes[0] || null;

  if (existingCount === 0) {
    const seeds = [
      {
        name: "Siêu hội giảm đến 50% mọi đơn ngon",
        description: "Giảm 50% (tối đa 40.000đ) cho mọi đơn hàng từ 60.000đ trên toàn FoodOrder VN.",
        promotionType: "PERCENTAGE",
        discountMode: "PERCENT",
        discountValue: 50,
        maxDiscount: 40000,
        minOrderValue: 60000,
        startDate: addDays(-7),
        endDate: addDays(30),
        usageLimit: 500,
        usedCount: 18,
        status: "ACTIVE",
        shopId: null,
        dishId: null,
        fundingSource: "PLATFORM",
        creatorRole: "ADMIN",
        applicableScope: "ALL_PLATFORM",
        terms: "Áp dụng cho tất cả nhà hàng đang mở cửa. Mỗi tài khoản sử dụng tối đa 2 lượt.",
        code: "FOOD50",
        perUserLimit: 2
      },
      {
        name: "Giảm ngay 25.000đ đơn từ 90.000đ",
        description: "Ưu đãi trừ trực tiếp 25.000đ cho đơn đặt món trưa & tối tiết kiệm.",
        promotionType: "FIXED_AMOUNT",
        discountMode: "FIXED",
        discountValue: 25000,
        maxDiscount: 25000,
        minOrderValue: 90000,
        startDate: addDays(-5),
        endDate: addDays(20),
        usageLimit: 300,
        usedCount: 12,
        status: "ACTIVE",
        shopId: null,
        dishId: null,
        fundingSource: "PLATFORM",
        creatorRole: "ADMIN",
        applicableScope: "ALL_PLATFORM",
        terms: "Áp dụng cho mọi phương thức thanh toán (COD & VietQR SePay).",
        code: "GIAM25K",
        perUserLimit: 2
      },
      {
        name: "Miễn phí giao hàng toàn thành phố",
        description: "Hỗ trợ 20.000đ chi phí vận chuyển cho đơn hàng từ 50.000đ trở lên.",
        promotionType: "FREE_SHIPPING",
        discountMode: "SHIPPING",
        discountValue: 20000,
        maxDiscount: 20000,
        minOrderValue: 50000,
        startDate: addDays(-3),
        endDate: addDays(15),
        usageLimit: 1000,
        usedCount: 44,
        status: "ACTIVE",
        shopId: null,
        dishId: null,
        fundingSource: "PLATFORM",
        creatorRole: "ADMIN",
        applicableScope: "ALL_PLATFORM",
        terms: "Tối đa 3 lượt mỗi khách trong thời gian diễn ra chương trình.",
        code: "FREESHIP20",
        perUserLimit: 3
      },
      {
        name: "Chào bạn mới - Giảm 40.000đ đơn đầu tiên",
        description: "Ưu đãi đặc biệt dành cho khách hàng lần đầu đặt món trên FoodOrder VN.",
        promotionType: "NEW_USER",
        discountMode: "FIXED",
        discountValue: 40000,
        maxDiscount: 40000,
        minOrderValue: 80000,
        startDate: addDays(-10),
        endDate: addDays(45),
        usageLimit: 400,
        usedCount: 25,
        status: "ACTIVE",
        shopId: null,
        dishId: null,
        fundingSource: "PLATFORM",
        creatorRole: "ADMIN",
        applicableScope: "ALL_PLATFORM",
        terms: "Chỉ áp dụng cho tài khoản khách hàng chưa có đơn hàng hợp lệ trước đó.",
        code: "NEWUSER40",
        perUserLimit: 1
      }
    ];

    if (shop1) {
      seeds.push({
        name: `Ưu đãi ${shop1.name} - Giảm 20%`,
        description: `Giảm 20% tối đa 30.000đ khi đặt món trực tiếp tại ${shop1.name}.`,
        promotionType: "PERCENTAGE",
        discountMode: "PERCENT",
        discountValue: 20,
        maxDiscount: 30000,
        minOrderValue: 100000,
        startDate: addDays(-2),
        endDate: addDays(14),
        usageLimit: 200,
        usedCount: 0,
        status: "ACTIVE",
        shopId: shop1.id,
        dishId: null,
        fundingSource: "STORE",
        creatorRole: "SELLER",
        applicableScope: "SHOP_ALL",
        terms: `Chỉ áp dụng cho đơn hàng đặt tại ${shop1.name}.`,
        code: "COMTAM20",
        perUserLimit: 2
      });
    }

    if (shop2) {
      seeds.push({
        name: `Combo tiết kiệm tại ${shop2.name} - Giảm 35.000đ`,
        description: `Đặt combo trưa/tối từ 120.000đ tại ${shop2.name} được giảm ngay 35.000đ.`,
        promotionType: "COMBO_DISCOUNT",
        discountMode: "FIXED",
        discountValue: 35000,
        maxDiscount: 35000,
        minOrderValue: 120000,
        startDate: addDays(-1),
        endDate: addDays(2),
        usageLimit: 150,
        usedCount: 16,
        status: "ACTIVE",
        shopId: shop2.id,
        dishId: null,
        fundingSource: "STORE",
        creatorRole: "SELLER",
        applicableScope: "SHOP_ALL",
        terms: `Chỉ áp dụng tại ${shop2.name}. Sắp hết hạn!`,
        code: `COMBO${shop2.id}35K`,
        perUserLimit: 2
      });
    }

    if (dish1) {
      seeds.push({
        name: `Ưu đãi món ${dish1.name} - Giảm 15.000đ`,
        description: `Giảm ngay 15.000đ khi giỏ hàng có món ${dish1.name}.`,
        promotionType: "DISH_DISCOUNT",
        discountMode: "FIXED",
        discountValue: 15000,
        maxDiscount: 15000,
        minOrderValue: 45000,
        startDate: addDays(-1),
        endDate: addDays(3),
        usageLimit: 100,
        usedCount: 11,
        status: "ACTIVE",
        shopId: dish1.shopId,
        dishId: dish1.id,
        fundingSource: "STORE",
        creatorRole: "SELLER",
        applicableScope: "SELECTED_DISHES",
        applicableDishIds: JSON.stringify([dish1.id]),
        terms: `Đơn hàng cần có món "${dish1.name}" và đạt tối thiểu 45.000đ.`,
        code: `DISH${dish1.id}15K`,
        perUserLimit: 2
      });
    }

    for (const item of seeds) {
      const { code, perUserLimit, ...promoData } = item;
      await prisma.promotion.create({
        data: {
          ...promoData,
          vouchers: {
            create: {
              code,
              usageLimit: promoData.usageLimit,
              usedCount: promoData.usedCount,
              perUserLimit,
              status: "ACTIVE"
            }
          }
        }
      });
    }
  }

  // Luôn đảm bảo có cặp voucher mẫu chuẩn FOODORDER50 (Sàn) và COMTAM20 (Cửa hàng)
  await ensureSampleDualVoucher({
    code: "FOODORDER50",
    perUserLimit: 3,
    promoData: {
      name: "Ưu đãi sàn FoodOrder VN - Giảm 50.000đ",
      description: "Giảm 50.000đ cho đơn từ 200.000đ toàn sàn. Toàn bộ chi phí do FoodOrder VN tài trợ.",
      promotionType: "FIXED_AMOUNT",
      discountMode: "FIXED",
      discountValue: 50000,
      maxDiscount: 50000,
      minOrderValue: 200000,
      startDate: addDays(-1),
      endDate: addDays(90),
      usageLimit: 1000,
      usedCount: 0,
      status: "ACTIVE",
      shopId: null,
      dishId: null,
      fundingSource: "PLATFORM",
      creatorRole: "ADMIN",
      applicableScope: "ALL_PLATFORM",
      terms: "Áp dụng toàn sàn FoodOrder VN cho đơn từ 200.000đ. Có thể kết hợp 1 voucher cửa hàng."
    }
  });

  if (shop1) {
    await ensureSampleDualVoucher({
      code: "COMTAM20",
      perUserLimit: 3,
      promoData: {
        name: `Ưu đãi ${shop1.name} - Giảm 20%`,
        description: `Giảm 20% tối đa 30.000đ cho đơn từ 100.000đ tại ${shop1.name}.`,
        promotionType: "PERCENTAGE",
        discountMode: "PERCENT",
        discountValue: 20,
        maxDiscount: 30000,
        minOrderValue: 100000,
        startDate: addDays(-1),
        endDate: addDays(60),
        usageLimit: 200,
        usedCount: 0,
        status: "ACTIVE",
        shopId: shop1.id,
        dishId: null,
        fundingSource: "STORE",
        creatorRole: "SELLER",
        applicableScope: "SHOP_ALL",
        terms: `Chỉ áp dụng tại ${shop1.name}. Do cửa hàng tài trợ.`
      }
    });
  }
};

export const ensurePromotionTables = async () => {
  if (initialized) return;
  if (typeof prisma?.$executeRawUnsafe !== "function") {
    initialized = true;
    return;
  }
  if (initPromise) return initPromise;

  initPromise = (async () => {
    for (const sql of CREATE_TABLES_SQL) {
      await prisma.$executeRawUnsafe(sql);
    }
    await ensureDualVoucherColumns();
    await seedInitialPromotions();
    initialized = true;
  })().finally(() => {
    initPromise = null;
  });

  return initPromise;
};
