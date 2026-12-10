import { Router } from "express";
import { ROLES } from "../../common/constants/roles.js";
import auth from "../../common/middlewares/auth.js";
import authorize from "../../common/middlewares/authorize.js";
import validate from "../../common/middlewares/validate.js";
import * as promotionController from "./promotion.controller.js";
import {
  applyVoucherSchema,
  createPromotionSchema,
  createVoucherSchema,
  promotionQuerySchema,
  promotionStatsQuerySchema,
  sellerCreatePromotionSchema,
  sellerUpdatePromotionSchema,
  updatePromotionSchema,
  updatePromotionStatusSchema
} from "./promotion.schema.js";

export const promotionRoutes = Router();
promotionRoutes.get("/", validate(promotionQuerySchema, "query"), promotionController.listPromotions);
promotionRoutes.get(
  "/available",
  validate(promotionQuerySchema, "query"),
  promotionController.listPromotions
);
promotionRoutes.post(
  "/validate",
  auth,
  authorize(ROLES.CUSTOMER),
  validate(applyVoucherSchema),
  promotionController.validateVouchers
);
promotionRoutes.post(
  "/apply",
  auth,
  authorize(ROLES.CUSTOMER),
  validate(applyVoucherSchema),
  promotionController.applyVoucher
);
promotionRoutes.get("/:id", promotionController.getPromotionById);

export const voucherRoutes = Router();
voucherRoutes.get("/", validate(promotionQuerySchema, "query"), promotionController.listVouchers);
voucherRoutes.post(
  "/validate",
  auth,
  authorize(ROLES.CUSTOMER),
  validate(applyVoucherSchema),
  promotionController.validateVouchers
);
voucherRoutes.post(
  "/apply",
  auth,
  authorize(ROLES.CUSTOMER),
  validate(applyVoucherSchema),
  promotionController.applyVoucher
);
voucherRoutes.post(
  "/:id/save",
  auth,
  authorize(ROLES.CUSTOMER),
  promotionController.saveVoucher
);
voucherRoutes.get("/:code", promotionController.getVoucherByCode);

export const userVoucherRoutes = Router();
userVoucherRoutes.use(auth, authorize(ROLES.CUSTOMER));
userVoucherRoutes.get("/me/vouchers", promotionController.getMyVouchers);
userVoucherRoutes.delete("/me/vouchers/:id", promotionController.deleteMyVoucher);

export const adminPromotionRoutes = Router();
adminPromotionRoutes.use(auth, authorize(ROLES.ADMIN));
adminPromotionRoutes.get(
  "/statistics",
  validate(promotionStatsQuerySchema, "query"),
  promotionController.adminGetStats
);
adminPromotionRoutes.get(
  "/stats",
  validate(promotionStatsQuerySchema, "query"),
  promotionController.adminGetStats
);
adminPromotionRoutes.get("/", promotionController.adminListPromotions);
adminPromotionRoutes.post("/", validate(createPromotionSchema), promotionController.adminCreatePromotion);
adminPromotionRoutes.get("/:id", promotionController.adminGetPromotionById);
adminPromotionRoutes.put("/:id", validate(updatePromotionSchema), promotionController.adminUpdatePromotion);
adminPromotionRoutes.patch(
  "/:id/status",
  validate(updatePromotionStatusSchema),
  promotionController.adminUpdatePromotionStatus
);
adminPromotionRoutes.get(
  "/:id/usages",
  validate(promotionStatsQuerySchema, "query"),
  promotionController.adminGetUsages
);
adminPromotionRoutes.delete("/:id", promotionController.adminDeletePromotion);
adminPromotionRoutes.post(
  "/:id/vouchers",
  validate(createVoucherSchema),
  promotionController.adminCreateVoucher
);

export const sellerPromotionRoutes = Router();
sellerPromotionRoutes.use(auth, authorize(ROLES.SELLER));
sellerPromotionRoutes.get(
  "/statistics",
  validate(promotionStatsQuerySchema, "query"),
  promotionController.sellerGetStatistics
);
sellerPromotionRoutes.get(
  "/stats",
  validate(promotionStatsQuerySchema, "query"),
  promotionController.sellerGetStatistics
);
sellerPromotionRoutes.get("/", promotionController.sellerListPromotions);
sellerPromotionRoutes.post(
  "/",
  validate(sellerCreatePromotionSchema),
  promotionController.sellerCreatePromotion
);
sellerPromotionRoutes.get("/:id", promotionController.sellerGetPromotionById);
sellerPromotionRoutes.put(
  "/:id",
  validate(sellerUpdatePromotionSchema),
  promotionController.sellerUpdatePromotion
);
sellerPromotionRoutes.patch(
  "/:id/status",
  validate(updatePromotionStatusSchema),
  promotionController.sellerUpdatePromotionStatus
);
sellerPromotionRoutes.get(
  "/:id/usages",
  validate(promotionStatsQuerySchema, "query"),
  promotionController.sellerGetUsages
);
sellerPromotionRoutes.delete("/:id", promotionController.sellerDeletePromotion);
