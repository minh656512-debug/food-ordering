-- =====================================================================
-- Migration: Bổ sung 3 người bán (nb_thao, nb_quang, nb_mai),
--            3 cửa hàng OPEN (4, 5, 6) và 30 món ăn (22..51)
-- Idempotent & an toàn khi MaTaiKhoan = 8 đã được tài khoản khác sử dụng
-- =====================================================================

USE food_ordering;
SET NAMES utf8mb4;

-- 1. Tài khoản người bán mới (để AUTO_INCREMENT tự cấp MaTaiKhoan còn trống)
INSERT IGNORE INTO TAI_KHOAN (TenDangNhap, MatKhau, VaiTro, TrangThai, NgayTao) VALUES
('nb_thao',  '$2b$10$8Q5pKwLRV./zCgPXcndfqOO/MvgJOr4ie8tiGYAi0j5GX.zNyvV/G', 'SELLER', 'ACTIVE', '2026-11-07 08:00:00'),
('nb_quang', '$2b$10$8Q5pKwLRV./zCgPXcndfqOO/MvgJOr4ie8tiGYAi0j5GX.zNyvV/G', 'SELLER', 'ACTIVE', '2026-11-08 08:00:00'),
('nb_mai',   '$2b$10$8Q5pKwLRV./zCgPXcndfqOO/MvgJOr4ie8tiGYAi0j5GX.zNyvV/G', 'SELLER', 'ACTIVE', '2026-11-09 08:00:00');

-- 2. Hồ sơ người bán 4..6 (tham chiếu động theo TenDangNhap)
INSERT IGNORE INTO NGUOI_BAN (MaNguoiBan, HoTen, Email, SoDienThoai, TAI_KHOANMaTaiKhoan) VALUES
(4, 'Nguyễn Thị Thảo', 'thao.nguyen@example.com',  '0902000004', (SELECT MaTaiKhoan FROM TAI_KHOAN WHERE TenDangNhap = 'nb_thao')),
(5, 'Trần Minh Quang', 'quang.tran@example.com',   '0902000005', (SELECT MaTaiKhoan FROM TAI_KHOAN WHERE TenDangNhap = 'nb_quang')),
(6, 'Bùi Ngọc Mai',    'mai.bui@example.com',      '0902000008', (SELECT MaTaiKhoan FROM TAI_KHOAN WHERE TenDangNhap = 'nb_mai'));

-- 3. 3 cửa hàng mở rộng (đều OPEN; giữ nguyên cửa hàng #3 PENDING_APPROVAL)
INSERT IGNORE INTO CUA_HANG (MaCuaHang, TenCuaHang, DiaChi, SoDienThoai, MoTa, GioMoCua, TrangThai, LyDoTuChoi, NgayTao, NGUOI_BANMaNguoiBan) VALUES
(4, 'Bún Chả Phố Cổ',    '18 Hàng Quạt, Hoàn Kiếm, Hà Nội',       '0243000004', 'Bún chả nướng than hoa, nem cua bể và các món bún Hà Nội.', '08:00 - 21:00', 'OPEN', NULL, '2026-11-07 09:00:00', 4),
(5, 'Bánh Mì Nóng Giòn', '56 Nguyễn Chí Thanh, Đống Đa, Hà Nội',  '0243000005', 'Bánh mì nướng giòn mỗi sáng, nhân đa dạng, kèm cà phê.',    '06:00 - 20:00', 'OPEN', NULL, '2026-11-08 09:00:00', 5),
(6, 'Chè Ba Miền',       '77 Giảng Võ, Ba Đình, Hà Nội',          '0243000008', 'Chè ba miền, sữa chua và bánh ngọt làm trong ngày.',        '10:00 - 22:00', 'OPEN', NULL, '2026-11-09 09:00:00', 6);

-- 4. 30 món ăn (22..51), map danh mục con từ 07_category_hierarchy.sql nếu tồn tại
INSERT IGNORE INTO MON_AN (MaMonAn, TenMonAn, MoTa, GiaBan, HinhAnh, TrangThai, DANH_MUCMaDanhMuc, CUA_HANGMaCuaHang) VALUES
(22, 'Bún chả đặc biệt',       'Chả miếng, chả viên, nem rán, bún lá, nước chấm chua ngọt',           65000, '/database/anh/bun-cha-dac-biet.jpg',        'AVAILABLE',   COALESCE((SELECT MaDanhMuc FROM DANH_MUC WHERE MaDanhMuc = 203), 2), 4),
(23, 'Bún chả thường',         'Chả nướng than hoa, bún lá, rau sống',                                50000, '/database/anh/bun-cha-thuong.jpg',          'AVAILABLE',   COALESCE((SELECT MaDanhMuc FROM DANH_MUC WHERE MaDanhMuc = 203), 2), 4),
(24, 'Bún nem rán',            'Nem rán giòn 3 cái, bún, rau thơm, nước chấm',                        50000, '/database/anh/bun-nem-ran.jpg',             'AVAILABLE',   COALESCE((SELECT MaDanhMuc FROM DANH_MUC WHERE MaDanhMuc = 104), 2), 4),
(25, 'Nem rán đặc biệt',       'Nem rán đặc biệt, 4 cái/phần',                                        35000, '/database/anh/nem-ran-dac-biet.jpg',        'AVAILABLE',   COALESCE((SELECT MaDanhMuc FROM DANH_MUC WHERE MaDanhMuc = 110), 4), 4),
(26, 'Nem cua bể',             'Nem cua bể nhân thịt, miến, mộc nhĩ, 4 cái/phần',                     45000, '/database/anh/nem-cua-be.jpg',              'AVAILABLE',   COALESCE((SELECT MaDanhMuc FROM DANH_MUC WHERE MaDanhMuc = 110), 4), 4),
(27, 'Bún thang',              'Gà xé, trứng thái chỉ, giò lụa, nước dùng thanh (món theo mùa)',      55000, '/database/anh/bun-thang.jpg',               'UNAVAILABLE', COALESCE((SELECT MaDanhMuc FROM DANH_MUC WHERE MaDanhMuc = 104), 2), 4),
(28, 'Trà chanh',              'Trà chanh tươi mát',                                                  15000, '/database/anh/tra-chanh.jpg',               'AVAILABLE',   COALESCE((SELECT MaDanhMuc FROM DANH_MUC WHERE MaDanhMuc = 107), 3), 4),
(29, 'Nước mía',               'Nước mía ép tươi, thêm quất',                                         15000, '/database/anh/nuoc-mia.jpg',                'AVAILABLE',   COALESCE((SELECT MaDanhMuc FROM DANH_MUC WHERE MaDanhMuc = 109), 3), 4),
(30, 'Bún ốc',                 'Bún ốc nguội, chuối xanh, tía tô, nước dùng chua nhẹ',                50000, '/database/anh/bun-oc.jpg',                  'AVAILABLE',   COALESCE((SELECT MaDanhMuc FROM DANH_MUC WHERE MaDanhMuc = 104), 2), 4),
(31, 'Nước mơ',                'Nước mơ ngâm đường phèn, thêm đá',                                    18000, '/database/anh/nuoc-mo.jpg',                 'AVAILABLE',   COALESCE((SELECT MaDanhMuc FROM DANH_MUC WHERE MaDanhMuc = 109), 3), 4),
(32, 'Bánh mì pate trứng',     'Pate gan, trứng ốp la, dưa chuột, rau mùi',                           25000, '/database/anh/banh-mi-pate-trung.webp',     'AVAILABLE',   4, 5),
(33, 'Bánh mì thịt nướng',     'Thịt nướng sả, đồ chua, sốt đặc biệt',                                30000, '/database/anh/banh-mi-thit-nuong.jpg',      'AVAILABLE',   4, 5),
(34, 'Bánh mì xíu mại',        'Xíu mại sốt cà, hành phi, rau thơm',                                  30000, '/database/anh/banh-mi-xiu-mai.jpg',         'AVAILABLE',   4, 5),
(35, 'Bánh mì chả cá',         'Chả cá chiên, dưa góp, rau răm',                                      28000, '/database/anh/banh-mi-cha-ca.jpg',          'AVAILABLE',   4, 5),
(36, 'Bánh mì xúc xích trứng', 'Xúc xích, trứng ốp la, tương ớt',                                     32000, '/database/anh/banh-mi-xuc-xich-trung.jpg',  'AVAILABLE',   4, 5),
(37, 'Bánh mì heo quay',       'Heo quay da giòn, đồ chua, nước sốt',                                 35000, '/database/anh/banh-mi-heo-quay.jpg',        'AVAILABLE',   4, 5),
(38, 'Sữa đậu nành',           'Sữa đậu nành nóng hoặc lạnh',                                         12000, '/database/anh/sua-dau-nanh.jpg',            'AVAILABLE',   3, 5),
(39, 'Cà phê đen đá',          'Cà phê phin đậm vị',                                                  18000, '/database/anh/ca-phe-den-da.jpg',           'AVAILABLE',   COALESCE((SELECT MaDanhMuc FROM DANH_MUC WHERE MaDanhMuc = 108), 3), 5),
(40, 'Bạc xỉu',                'Cà phê pha nhiều sữa, ít đắng',                                       25000, '/database/anh/bac-xiu.webp',                'AVAILABLE',   COALESCE((SELECT MaDanhMuc FROM DANH_MUC WHERE MaDanhMuc = 108), 3), 5),
(41, 'Cà phê muối',            'Cà phê kem muối béo mặn nhẹ',                                         28000, '/database/anh/ca-phe-muoi.jpg',             'AVAILABLE',   COALESCE((SELECT MaDanhMuc FROM DANH_MUC WHERE MaDanhMuc = 108), 3), 5),
(42, 'Chè khúc bạch',          'Khúc bạch, nhãn, hạnh nhân',                                          25000, '/database/anh/che-khuc-bach-vung-mien.webp','AVAILABLE',   COALESCE((SELECT MaDanhMuc FROM DANH_MUC WHERE MaDanhMuc = 112), 5), 6),
(43, 'Chè thái',               'Trái cây, thạch, nước cốt dừa',                                       25000, '/database/anh/che-thai.jpg',                'AVAILABLE',   COALESCE((SELECT MaDanhMuc FROM DANH_MUC WHERE MaDanhMuc = 112), 5), 6),
(44, 'Chè đậu xanh',           'Đậu xanh nấu nhừ, nước cốt dừa',                                      18000, '/database/anh/che-dau-xanh.jpg',            'AVAILABLE',   COALESCE((SELECT MaDanhMuc FROM DANH_MUC WHERE MaDanhMuc = 112), 5), 6),
(45, 'Chè bà ba',              'Khoai lang, khoai mì, bột báng, nước cốt dừa',                        22000, '/database/anh/che-ba-ba.jpg',               'AVAILABLE',   COALESCE((SELECT MaDanhMuc FROM DANH_MUC WHERE MaDanhMuc = 112), 5), 6),
(46, 'Chè sương sa hạt lựu',   'Sương sa, hạt lựu, nước cốt dừa',                                     25000, '/database/anh/che-suong-sa-hat-luu.jpg',    'AVAILABLE',   COALESCE((SELECT MaDanhMuc FROM DANH_MUC WHERE MaDanhMuc = 112), 5), 6),
(47, 'Chè dưỡng nhan',         'Tuyết yến, táo đỏ, kỷ tử, nhãn nhục',                                 32000, '/database/anh/che-duong-nhan.jpg',          'AVAILABLE',   COALESCE((SELECT MaDanhMuc FROM DANH_MUC WHERE MaDanhMuc = 112), 5), 6),
(48, 'Sữa chua nếp cẩm',       'Sữa chua tự làm, nếp cẩm dẻo',                                        25000, '/database/anh/sua-chua-nep-cam.webp',       'AVAILABLE',   5, 6),
(49, 'Sữa chua trân châu',     'Sữa chua, trân châu đường đen',                                       25000, '/database/anh/sua-chua-tran-chau.jpg',      'AVAILABLE',   5, 6),
(50, 'Bánh flan caramel',      'Flan caramel mềm mịn',                                                18000, '/database/anh/banh-flan.webp',              'AVAILABLE',   COALESCE((SELECT MaDanhMuc FROM DANH_MUC WHERE MaDanhMuc = 113), 5), 6),
(51, 'Bánh bò nướng',          'Bánh bò nướng rễ tre, nước cốt dừa',                                  20000, '/database/anh/banh-bo-nuong.jpg',           'AVAILABLE',   COALESCE((SELECT MaDanhMuc FROM DANH_MUC WHERE MaDanhMuc = 113), 5), 6);
