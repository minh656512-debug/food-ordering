import { Router } from "express";
import { ROLES } from "../../common/constants/roles.js";
import auth from "../../common/middlewares/auth.js";
import authorize from "../../common/middlewares/authorize.js";
import * as restaurantController from "./restaurant.controller.js";

const router = Router();

// Phải đặt trước "/:id" để không bị Express hiểu "followed" là mã nhà hàng
router.get("/followed", auth, authorize(ROLES.CUSTOMER), restaurantController.getFollowed);

router.get("/:id", restaurantController.getById);
router.post("/:id/follow/toggle", auth, authorize(ROLES.CUSTOMER), restaurantController.toggleFollow);
router.get("/:id/dishes", restaurantController.getDishes);
router.get("/:id/categories", restaurantController.getCategories);
router.get("/:id/popular-dishes", restaurantController.getPopularDishes);
router.get("/:id/reviews", restaurantController.getReviews);
router.post("/:id/reviews", auth, authorize(ROLES.CUSTOMER), restaurantController.createReview);

export default router;
