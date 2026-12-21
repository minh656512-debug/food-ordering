import { Router } from "express";
import { ROLES } from "./common/constants/roles.js";
import auth from "./common/middlewares/auth.js";
import authorize from "./common/middlewares/authorize.js";
import { ok } from "./common/utils/apiResponse.js";
import realtimeRoutes from "./common/realtime/realtime.routes.js";
import uploadRoutes from "./common/uploads/upload.routes.js";
import accountRoutes from "./modules/account/account.routes.js";
import authRoutes from "./modules/account/auth.routes.js";
import customerRoutes from "./modules/account/customer.routes.js";
import sellerRoutes from "./modules/account/seller.routes.js";
import shopRoutes from "./modules/account/shop.routes.js";
import shopSellerRoutes from "./modules/account/shop.seller.routes.js";
import sellerAdminRoutes from "./modules/account/seller.admin.routes.js";
import accountAdminRoutes from "./modules/account/account.admin.routes.js";
import categoryRoutes from "./modules/menu/category.routes.js"
import dishRoutes, { sellerDishRoutes } from "./modules/menu/dish.routes.js";
import cartRoutes from "./modules/menu/cart.routes.js";
import restaurantRoutes from "./modules/menu/restaurant.routes.js";
import reviewRoutes, { adminReviewRoutes, sellerReviewRoutes } from "./modules/menu/review.routes.js";
import favoriteRoutes from "./modules/menu/favorite.routes.js";
import {
    adminPromotionRoutes,
    promotionRoutes,
    sellerPromotionRoutes,
    userVoucherRoutes,
    voucherRoutes
} from "./modules/promotion/promotion.routes.js";

// Module Order (BE3)
import orderRoutes, {
    adminOrderRoutes,
    sellerOrderRoutes
} from "./modules/order/order.routes.js";

import paymentRoutes, {
    adminTransactionRoutes
} from "./modules/order/payment.routes.js";

import refundRoutes, {
    adminRefundRoutes,
    refundRoutes as refundPublicRoutes,
    sellerRefundRoutes
} from "./modules/order/refund.routes.js";

import shopStatisticRoutes, {
    adminStatisticRoutes,
    sellerRevenueRoutes
} from "./modules/order/statistic.routes.js";

// Gộp router của các module, tiền tố /api/v1 được gắn ở app.js.
const router = Router();

router.get("/health", (req, res) => res.json(ok(null, "Food Ordering API is running")));
router.use("/realtime", realtimeRoutes);
router.use("/uploads", uploadRoutes);

// ---------------------------------------------------------------------
// Phân quyền theo nhóm đường dẫn
//   Công khai : /auth/**, GET /dishes/**, GET /shops/**  (khai báo trong route của từng module)
//   /admin/** : chỉ ADMIN      /seller/** : chỉ SELLER
//   Còn lại   : tự gắn `auth` (và `authorize` nếu cần) ở từng route
// Hai chốt chặn dưới đặt TRƯỚC các router để route nào thêm vào /admin, /seller sau này
// đều tự động được bảo vệ.
// ---------------------------------------------------------------------
router.use("/admin", auth, authorize(ROLES.ADMIN));
router.use("/seller", auth, authorize(ROLES.SELLER));

// module account (BE1)
router.use("/auth", authRoutes);
router.use("/accounts", accountRoutes);
router.use("/customers", customerRoutes);
router.use("/sellers", sellerRoutes);
router.use("/shops", shopRoutes);
// Giai đoạn 3: duyệt người bán, quản lý tài khoản (ADMIN) và quản lý cửa hàng của tôi (SELLER)
router.use("/admin/sellers", sellerAdminRoutes);
router.use("/admin/accounts", accountAdminRoutes);
router.use("/seller/shop", shopSellerRoutes);

// module menu (BE2) và module order (BE3): mỗi người thêm router của mình vào đây
// router.use("/dishes", dishRoutes);
// module menu (BE2) - bổ sung sau
// module order (BE3)
router.use("/orders", orderRoutes);
router.use("/orders", refundRoutes);

router.use("/seller/orders", sellerOrderRoutes);
router.use("/seller/dishes", sellerDishRoutes);
router.use("/seller/refunds", sellerRefundRoutes);
router.use("/seller/revenue", sellerRevenueRoutes);
router.use("/seller/promotions", sellerPromotionRoutes);
router.use("/seller/reviews", sellerReviewRoutes);

router.use("/payments", paymentRoutes);
router.use("/refunds", refundPublicRoutes);

router.use("/shops", shopStatisticRoutes);

router.use("/admin/orders", adminOrderRoutes);
router.use("/admin/refunds", adminRefundRoutes);
router.use("/admin/transactions", adminTransactionRoutes);
router.use("/admin/statistics", adminStatisticRoutes);
router.use("/admin/promotions", adminPromotionRoutes);
router.use("/admin/reviews", adminReviewRoutes);

router.use('/categories', categoryRoutes);

router.use("/dishes", dishRoutes);
router.use("/restaurants", restaurantRoutes);
router.use("/promotions", promotionRoutes);
router.use("/vouchers", voucherRoutes);
router.use("/users", userVoucherRoutes);

router.use("/carts", cartRoutes);
router.use("/cart", cartRoutes);

router.use("/reviews", reviewRoutes);
router.use("/favorites", favoriteRoutes);

export default router;
