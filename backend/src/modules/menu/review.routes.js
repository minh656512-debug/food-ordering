import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';
import multer from 'multer';
import auth from '../../common/middlewares/auth.js';
import authorize from '../../common/middlewares/authorize.js';
import validate from '../../common/middlewares/validate.js';
import { ROLES } from '../../common/constants/roles.js';
import AppError from '../../common/utils/AppError.js';
import * as reviewController from './review.controller.js';
import {
  adminReviewStatsQuerySchema,
  adminReviewsQuerySchema,
  createDishReviewSchema,
  createStoreReviewSchema,
  moderateReviewSchema,
  publicDishReviewsQuerySchema,
  publicStoreReviewsQuerySchema,
  replyReviewSchema,
  reportReviewSchema,
  resolveReportSchema,
  sellerReviewsQuerySchema,
  updateDishReviewSchema,
  updateReplySchema,
  updateStoreReviewSchema
} from './review.schema.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadDir = path.resolve(__dirname, '../../../uploads/reviews');
fs.mkdirSync(uploadDir, { recursive: true });

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext) ? ext : '.jpg';
    cb(null, `rev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${safeExt}`);
  }
});

const upload = multer({
  storage,
  limits: { files: 5, fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      return cb(new AppError(400, 'INVALID_IMAGE_TYPE', 'Chỉ chấp nhận ảnh JPG, PNG, WEBP hoặc GIF'));
    }
    cb(null, true);
  }
});

// ---- Public + Customer + Report (/api/v1/reviews) ----
const router = Router();

router.get('/dish/:dishId', validate(publicDishReviewsQuerySchema, 'query'), reviewController.getByDish);
router.get('/shop/:shopId', validate(publicStoreReviewsQuerySchema, 'query'), reviewController.getByShop);

router.get('/order/:orderId/status', auth, authorize(ROLES.CUSTOMER), reviewController.getOrderReviewStatus);
router.get('/my', auth, authorize(ROLES.CUSTOMER), reviewController.getMyReviews);
router.post('/upload', auth, authorize(ROLES.CUSTOMER), upload.array('images', 5), reviewController.uploadImages);

router.post('/dishes', auth, authorize(ROLES.CUSTOMER), validate(createDishReviewSchema), reviewController.createDishReview);
router.put('/dishes/:id', auth, authorize(ROLES.CUSTOMER), validate(updateDishReviewSchema), reviewController.updateDishReview);
router.delete('/dishes/:id', auth, authorize(ROLES.CUSTOMER), reviewController.deleteDishReview);

router.post('/stores', auth, authorize(ROLES.CUSTOMER), validate(createStoreReviewSchema), reviewController.createStoreReview);
router.put('/stores/:id', auth, authorize(ROLES.CUSTOMER), validate(updateStoreReviewSchema), reviewController.updateStoreReview);
router.delete('/stores/:id', auth, authorize(ROLES.CUSTOMER), reviewController.deleteStoreReview);

router.post('/reports', auth, authorize(ROLES.CUSTOMER, ROLES.SELLER), validate(reportReviewSchema), reviewController.reportReview);

// ---- Seller (/api/v1/seller/reviews) ----
export const sellerReviewRoutes = Router();
sellerReviewRoutes.get('/', validate(sellerReviewsQuerySchema, 'query'), reviewController.listSellerReviews);
sellerReviewRoutes.post('/:id/reply', validate(replyReviewSchema), reviewController.replyToReview);
sellerReviewRoutes.put('/replies/:replyId', validate(updateReplySchema), reviewController.updateReply);
sellerReviewRoutes.delete('/replies/:replyId', reviewController.deleteReply);

// ---- Admin (/api/v1/admin/reviews) ----
export const adminReviewRoutes = Router();
adminReviewRoutes.get('/statistics', validate(adminReviewStatsQuerySchema, 'query'), reviewController.adminGetStatistics);
adminReviewRoutes.get('/reports', reviewController.adminListReports);
adminReviewRoutes.patch('/reports/:reportId', validate(resolveReportSchema), reviewController.adminResolveReport);
adminReviewRoutes.get('/', validate(adminReviewsQuerySchema, 'query'), reviewController.adminListReviews);
adminReviewRoutes.get('/:targetType/:id/logs', reviewController.adminGetModerationLogs);
adminReviewRoutes.patch('/:id/moderate', validate(moderateReviewSchema), reviewController.adminModerateReview);

export default router;
