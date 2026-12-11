// Dữ liệu mẫu khớp với DuLieu.sql và chuẩn camelCase (Mục 6.1)
export const initialMockDb = {
  accounts: [
    { id: 1, username: 'admin',   role: 'ADMIN',    status: 'ACTIVE',           createdAt: '2026-10-01 08:00:00' },
    { id: 2, username: 'kh_an',   role: 'CUSTOMER', status: 'ACTIVE',           createdAt: '2026-10-05 09:00:00' },
    { id: 3, username: 'kh_binh', role: 'CUSTOMER', status: 'ACTIVE',           createdAt: '2026-10-06 10:30:00' },
    { id: 4, username: 'kh_chau', role: 'CUSTOMER', status: 'ACTIVE',           createdAt: '2026-10-07 14:15:00' },
    { id: 5, username: 'nb_hung', role: 'SELLER',   status: 'ACTIVE',           createdAt: '2026-10-02 08:30:00' },
    { id: 6, username: 'nb_lan',  role: 'SELLER',   status: 'ACTIVE',           createdAt: '2026-10-03 08:45:00' },
    { id: 7, username: 'nb_minh', role: 'SELLER',   status: 'PENDING_APPROVAL', createdAt: '2026-11-28 16:00:00' },
    { id: 8, username: 'kh_duc',  role: 'CUSTOMER', status: 'LOCKED',           createdAt: '2026-10-12 11:20:00' },
    { id: 9, username: 'nb_tuan', role: 'SELLER',   status: 'PENDING_APPROVAL', createdAt: '2026-11-18 14:10:00' }
  ],
  customers: [
    { id: 1, fullName: 'Nguyễn Văn An', email: 'an.nguyen@example.com', phone: '0901000001', address: '12 Ngõ 45 Trần Cung, Cầu Giấy, Hà Nội', loyaltyPoints: 10, accountId: 2 },
    { id: 2, fullName: 'Trần Thị Bình', email: 'binh.tran@example.com', phone: '0901000002', address: '88 Nguyễn Trãi, Thanh Xuân, Hà Nội', loyaltyPoints: 12, accountId: 3 },
    { id: 3, fullName: 'Lê Minh Châu',  email: 'chau.le@example.com',   phone: '0901000003', address: '5 Ngõ 120 Hoàng Quốc Việt, Cầu Giấy, Hà Nội', loyaltyPoints: 0, accountId: 4 },
    { id: 4, fullName: 'Hoàng Anh Đức', email: 'duc.hoang@example.com', phone: '0901000004', address: '42 Giải Phóng, Hai Bà Trưng, Hà Nội', loyaltyPoints: 24, accountId: 8 }
  ],
  sellers: [
    { id: 1, fullName: 'Phạm Quốc Hùng', email: 'hung.pham@example.com', phone: '0902000001', accountId: 5 },
    { id: 2, fullName: 'Đỗ Thị Lan',     email: 'lan.do@example.com',    phone: '0902000002', accountId: 6 },
    { id: 3, fullName: 'Vũ Đức Minh',    email: 'minh.vu@example.com',   phone: '0902000003', accountId: 7 },
    { id: 4, fullName: 'Trịnh Tuấn Kiệt', email: 'kiet.trinh@example.com', phone: '0902000004', accountId: 9 }
  ],
  shops: [
    { id: 1, name: 'Cơm Tấm Cô Ba', address: '25 Tạ Quang Bửu, Hai Bà Trưng, Hà Nội', phone: '0243000001', description: 'Cơm tấm, bún và đồ uống nấu tại chỗ, giao nhanh trong bán kính 5 km.', openingHours: '07:00 - 21:00', status: 'OPEN', rejectReason: null, createdAt: '2026-10-02 09:00:00', sellerId: 1 },
    { id: 2, name: 'Phở Gia Truyền & Trà Sữa', address: '102 Xuân Thủy, Cầu Giấy, Hà Nội', phone: '0243000002', description: 'Phở nước dùng ninh xương 12 tiếng, thêm trà sữa và đồ ăn vặt.', openingHours: '06:00 - 22:00', status: 'OPEN', rejectReason: null, createdAt: '2026-10-03 09:00:00', sellerId: 2 },
    { id: 3, name: 'Bánh Mì Chảo Minh Béo', address: '7 Phạm Văn Đồng, Bắc Từ Liêm, Hà Nội', phone: '0243000003', description: 'Bánh mì chảo, xúc xích, trứng ốp la.', openingHours: '06:30 - 14:00', status: 'PENDING_APPROVAL', rejectReason: null, createdAt: '2026-11-28 16:10:00', sellerId: 3 },
    { id: 4, name: 'Bún Đậu Mắm Tôm Tuấn Kiệt', address: '19 Hồ Tùng Mậu, Nam Từ Liêm, Hà Nội', phone: '0243000004', description: 'Bún đậu mắm tôm mẹt đặc biệt, chả cốm, nem rán.', openingHours: '10:00 - 21:30', status: 'REJECTED', rejectReason: 'Giấy chứng nhận VSATTP chưa rõ nét, vui lòng bổ sung ảnh mới.', createdAt: '2026-11-18 14:20:00', sellerId: 4 }
  ],
  categories: [
    { id: 1,   name: 'Cơm',                   description: 'Các món cơm',                   icon: 'utensils', status: 'VISIBLE', parentId: null },
    { id: 2,   name: 'Bún - Phở - Mì',        description: 'Các món nước và món trộn',      icon: 'soup',     status: 'VISIBLE', parentId: null },
    { id: 3,   name: 'Đồ uống',               description: 'Nước ép, trà, cà phê, sinh tố', icon: 'coffee',   status: 'VISIBLE', parentId: null },
    { id: 4,   name: 'Ăn vặt',                description: 'Món ăn nhẹ, ăn kèm',            icon: 'cookie',   status: 'VISIBLE', parentId: null },
    { id: 5,   name: 'Tráng miệng',           description: 'Chè, bánh ngọt',                icon: 'cake',     status: 'VISIBLE', parentId: null },
    { id: 101, name: 'Cơm tấm',               description: 'Các món cơm tấm sườn bì chả',      icon: 'utensils', status: 'VISIBLE', parentId: 1 },
    { id: 102, name: 'Cơm gà',                description: 'Cơm gà xối mỡ, cơm gà luộc',        icon: 'utensils', status: 'VISIBLE', parentId: 1 },
    { id: 103, name: 'Cơm chiên & Cơm rang',  description: 'Các món cơm chiên và cơm rang',     icon: 'utensils', status: 'VISIBLE', parentId: 1 },
    { id: 104, name: 'Bún',                   description: 'Bún chả, bún bò Huế, bún riêu',     icon: 'soup',     status: 'VISIBLE', parentId: 2 },
    { id: 105, name: 'Phở',                   description: 'Phở bò, phở gà truyền thống',       icon: 'soup',     status: 'VISIBLE', parentId: 2 },
    { id: 106, name: 'Mì',                    description: 'Mì xào, mì nước, mì trộn',          icon: 'soup',     status: 'VISIBLE', parentId: 2 },
    { id: 107, name: 'Trà & Trà sữa',         description: 'Trà trái cây, trà sữa trân châu',   icon: 'coffee',   status: 'VISIBLE', parentId: 3 },
    { id: 108, name: 'Cà phê',                description: 'Cà phê phin, cà phê sữa đá',        icon: 'coffee',   status: 'VISIBLE', parentId: 3 },
    { id: 109, name: 'Nước ép & Sinh tố',     description: 'Nước chanh tươi, sinh tố trái cây', icon: 'coffee',   status: 'VISIBLE', parentId: 3 },
    { id: 110, name: 'Đồ chiên',              description: 'Nem rán, khoai tây chiên giòn',     icon: 'cookie',   status: 'VISIBLE', parentId: 4 },
    { id: 111, name: 'Gỏi cuốn',              description: 'Gỏi cuốn tôm thịt tươi ngon',       icon: 'cookie',   status: 'VISIBLE', parentId: 4 },
    { id: 112, name: 'Chè',                   description: 'Chè khúc bạch và các món chè mát',  icon: 'cake',     status: 'VISIBLE', parentId: 5 },
    { id: 113, name: 'Bánh ngọt & Flan',      description: 'Bánh flan caramel, bánh ngọt',      icon: 'cake',     status: 'VISIBLE', parentId: 5 },
    { id: 201, name: 'Cơm tấm sườn',          description: 'Cơm tấm sườn nướng mật ong',        icon: 'utensils', status: 'VISIBLE', parentId: 101 },
    { id: 202, name: 'Cơm tấm sườn bì chả',   description: 'Cơm tấm đầy đủ sườn bì chả trứng',  icon: 'utensils', status: 'VISIBLE', parentId: 101 },
    { id: 203, name: 'Bún chả',               description: 'Bún chả nướng than hoa Hà Nội',     icon: 'soup',     status: 'VISIBLE', parentId: 104 },
    { id: 204, name: 'Bún bò',                description: 'Bún bò Huế chuẩn vị',               icon: 'soup',     status: 'VISIBLE', parentId: 104 },
    { id: 205, name: 'Bún riêu',              description: 'Bún riêu cua đồng truyền thống',    icon: 'soup',     status: 'VISIBLE', parentId: 104 },
    { id: 206, name: 'Phở bò',                description: 'Phở bò tái, nạm, gầu',              icon: 'soup',     status: 'VISIBLE', parentId: 105 },
    { id: 207, name: 'Phở gà',                description: 'Phở gà ta xé phay',                 icon: 'soup',     status: 'VISIBLE', parentId: 105 }
  ],
  dishes: [
    { id: 1,  name: 'Cơm tấm sườn nướng',   description: 'Sườn nướng mật ong, kèm dưa leo và nước mắm', price: 45000, status: 'AVAILABLE', categoryId: 201, shopId: 1 },
    { id: 2,  name: 'Cơm tấm sườn bì chả',  description: 'Sườn, bì, chả trứng hấp', price: 55000, status: 'AVAILABLE', categoryId: 202, shopId: 1 },
    { id: 3,  name: 'Cơm gà xối mỡ',        description: 'Đùi gà giòn da, cơm vàng', price: 50000, status: 'AVAILABLE', categoryId: 102, shopId: 1 },
    { id: 4,  name: 'Cơm rang dưa bò',      description: 'Cơm rang với dưa cải và thịt bò xào', price: 55000, status: 'AVAILABLE', categoryId: 103, shopId: 1 },
    { id: 5,  name: 'Bún chả Hà Nội',       description: 'Chả nướng than hoa, bún lá, nước chấm chua ngọt', price: 50000, status: 'AVAILABLE', categoryId: 203, shopId: 1 },
    { id: 6,  name: 'Bún bò Huế',           description: 'Nước dùng sả ớt, giò heo, chả cua', price: 55000, status: 'AVAILABLE', categoryId: 204, shopId: 1 },
    { id: 7,  name: 'Nước chanh',           description: 'Chanh tươi vắt, ít đường', price: 15000, status: 'AVAILABLE', categoryId: 109, shopId: 1 },
    { id: 8,  name: 'Trà đào cam sả',       description: 'Trà đen, đào ngâm, cam, sả', price: 30000, status: 'AVAILABLE', categoryId: 107, shopId: 1 },
    { id: 9,  name: 'Chè khúc bạch',        description: 'Khúc bạch, nhãn, hạnh nhân', price: 25000, status: 'AVAILABLE', categoryId: 112, shopId: 1 },
    { id: 10, name: 'Nem rán',              description: 'Nem rán giòn, 4 cái/phần', price: 35000, status: 'AVAILABLE', categoryId: 110, shopId: 1 },
    { id: 11, name: 'Phở bò tái',           description: 'Bánh phở, bò tái, nước dùng ninh xương', price: 55000, status: 'AVAILABLE', categoryId: 206, shopId: 2 },
    { id: 12, name: 'Phở gà',               description: 'Gà ta xé, hành lá, chanh', price: 50000, status: 'AVAILABLE', categoryId: 207, shopId: 2 },
    { id: 13, name: 'Mì xào hải sản',       description: 'Mì trứng xào tôm, mực, rau cải', price: 60000, status: 'AVAILABLE', categoryId: 106, shopId: 2 },
    { id: 14, name: 'Trà sữa trân châu',    description: 'Trà sữa, trân châu đen nấu mỗi ngày', price: 35000, status: 'AVAILABLE', categoryId: 107, shopId: 2 },
    { id: 15, name: 'Cà phê sữa đá',        description: 'Cà phê phin, sữa đặc', price: 25000, status: 'AVAILABLE', categoryId: 108, shopId: 2 },
    { id: 16, name: 'Sinh tố bơ',           description: 'Bơ sáp xay với sữa đặc', price: 35000, status: 'AVAILABLE', categoryId: 109, shopId: 2 },
    { id: 17, name: 'Bánh flan',            description: 'Flan caramel mềm mịn', price: 20000, status: 'AVAILABLE', categoryId: 113, shopId: 2 },
    { id: 18, name: 'Khoai tây chiên',      description: 'Khoai tây chiên giòn, sốt mayonnaise', price: 30000, status: 'AVAILABLE', categoryId: 110, shopId: 2 },
    { id: 19, name: 'Gỏi cuốn tôm thịt',    description: '2 cuốn/phần, nước chấm tương đậu phộng', price: 40000, status: 'AVAILABLE', categoryId: 111, shopId: 2 },
    { id: 20, name: 'Cơm chiên dương châu', description: 'Cơm chiên trứng, lạp xưởng, tôm', price: 45000, status: 'AVAILABLE', categoryId: 103, shopId: 2 },
    { id: 21, name: 'Bún riêu cua',         description: 'Món theo mùa, hiện tạm ngừng bán', price: 50000, status: 'UNAVAILABLE', categoryId: 205, shopId: 2 }
  ]
};

// ---------------------------------------------------------------------------
// Đơn hàng mẫu (DON_HANG / CHITIET_DON_HANG / THANH_TOAN / HOAN_TIEN)
// Người bán đăng nhập mặc định = shop 1.
// ---------------------------------------------------------------------------
const dishPrice = (id) => initialMockDb.dishes.find((d) => d.id === id).price;
const mkItems = (orderId, list) =>
  list.map(([dishId, quantity, note], i) => ({
    id: orderId * 10 + i + 1, dishId, quantity, price: dishPrice(dishId), ...(note ? { note } : {}),
  }));
const mkTotal = (items) => items.reduce((s, it) => s + it.price * it.quantity, 0);

// [id, customerId, shopId, status, method, payStatus, createdAt, items, note, reason, hasRefund]
const orderSpecs = [
  [1, 1, 1, 'PENDING', 'SEPAY', 'UNPAID', '2026-11-30T11:05:00+07:00', [[1, 2], [7, 1]], 'Ít cay, thêm dưa leo', null, false],
  [2, 2, 1, 'PENDING', 'COD', 'UNPAID', '2026-11-30T11:20:00+07:00', [[5, 1], [8, 1]], null, null, false],
  [3, 3, 1, 'CONFIRMED', 'SEPAY', 'PAID', '2026-11-30T10:40:00+07:00', [[2, 1], [9, 1]], 'Giao trước 12h giúp mình', null, false],
  [4, 1, 1, 'PREPARING', 'SEPAY', 'PAID', '2026-11-30T10:10:00+07:00', [[3, 2]], 'Không hành', null, false],
  [5, 2, 1, 'DELIVERING', 'COD', 'UNPAID', '2026-11-30T09:50:00+07:00', [[6, 1], [10, 1]], null, null, false],
  [6, 3, 1, 'COMPLETED', 'SEPAY', 'PAID', '2026-11-28T18:30:00+07:00', [[1, 1], [4, 1], [8, 2]], null, null, false],
  [7, 1, 1, 'COMPLETED', 'COD', 'PAID', '2026-11-27T12:15:00+07:00', [[5, 2]], 'Nhiều rau sống', null, false],
  [8, 2, 1, 'CANCELLED', 'SEPAY', 'PAID', '2026-11-29T19:00:00+07:00', [[2, 2], [7, 2]], null, 'Khách đổi ý, đặt nhầm địa chỉ', false],
  [9, 3, 1, 'REJECTED', 'SEPAY', 'PAID', '2026-11-29T20:10:00+07:00', [[3, 1], [9, 1]], null, 'Quán hết món Cơm gà xối mỡ', false],
  [10, 1, 2, 'CANCELLED', 'SEPAY', 'REFUNDED', '2026-11-26T13:00:00+07:00', [[11, 1], [14, 1]], null, 'Khách hủy do giao chậm', true],
  [11, 2, 2, 'REJECTED', 'SEPAY', 'REFUNDED', '2026-11-25T17:45:00+07:00', [[13, 1], [15, 1]], 'Ít dầu', 'Quán đóng cửa sớm', true],
  [12, 3, 2, 'COMPLETED', 'SEPAY', 'PAID', '2026-11-28T12:00:00+07:00', [[12, 1], [17, 1], [14, 1]], null, null, false],
  [13, 1, 2, 'PREPARING', 'COD', 'UNPAID', '2026-11-30T10:30:00+07:00', [[20, 2], [19, 1]], 'Gọi trước khi giao', null, false],
  [14, 2, 2, 'PENDING', 'SEPAY', 'UNPAID', '2026-11-30T11:30:00+07:00', [[11, 2]], null, null, false],
  [15, 3, 2, 'CANCELLED', 'COD', 'UNPAID', '2026-11-27T08:20:00+07:00', [[16, 1]], null, 'Khách không có nhà', false],
  [16, 1, 1, 'CANCELLED', 'SEPAY', 'UNPAID', '2026-11-26T09:00:00+07:00', [[4, 1]], null, 'Quá hạn thanh toán', false],
  [17, 1, 1, 'COMPLETED', 'SEPAY', 'PAID', '2026-12-01T10:15:00+07:00', [[1, 2], [8, 1]], 'Thêm nước mắm tỏi ớt', null, false],
  [18, 2, 1, 'COMPLETED', 'COD', 'PAID', '2026-12-01T11:35:00+07:00', [[3, 1], [5, 1], [7, 1]], null, null, false],
  [19, 3, 2, 'COMPLETED', 'SEPAY', 'PAID', '2026-12-01T09:45:00+07:00', [[11, 2], [14, 1]], null, null, false],
];

const stamp = (iso, mins) => new Date(new Date(iso).getTime() + mins * 60000).toISOString();

export const orders = orderSpecs.map(([id, customerId, shopId, status, , , createdAt, list, note, reason]) => {
  const customer = initialMockDb.customers.find((c) => c.id === customerId);
  const items = mkItems(id, list);
  return {
    id, customerId, shopId, status, totalAmount: mkTotal(items),
    receiverName: customer.fullName, receiverPhone: customer.phone, deliveryAddress: customer.address,
    note, reason, createdAt: new Date(createdAt).toISOString(),
    updatedAt: stamp(createdAt, status === 'PENDING' ? 0 : 25), items,
  };
});

export const payments = orderSpecs.map(([id, , , , method, payStatus, createdAt]) => {
  const total = orders.find((o) => o.id === id).totalAmount;
  const paid = payStatus === 'PAID' || payStatus === 'REFUNDED';
  const ref = String(id).padStart(4, '0');
  return {
    id, orderId: id, method, status: payStatus, amount: total,
    transactionId: method === 'SEPAY' && paid ? `SP2611${ref}` : null,
    paidAt: paid ? stamp(createdAt, 3) : null,
  };
});

export const refunds = orderSpecs
  .filter((s) => s[10])
  .map(([id, , , , , , createdAt, , , reason], i) => ({
    id: i + 1, paymentId: id, orderId: id,
    amount: orders.find((o) => o.id === id).totalAmount, reason, refundedAt: stamp(createdAt, 90),
  }));
