import { Router } from "express";
import { ROLES } from "../../common/constants/roles.js";
import auth from "../../common/middlewares/auth.js";
import authorize from "../../common/middlewares/authorize.js";
import * as favoriteController from "./favorite.controller.js";

const router = Router();

router.use(auth, authorize(ROLES.CUSTOMER));

router.get("/dishes", favoriteController.getMyFavorites);
router.post("/dishes/:dishId/toggle", favoriteController.toggleFavorite);
router.post("/dishes/:dishId", favoriteController.addFavorite);
router.delete("/dishes/:dishId", favoriteController.removeFavorite);

export default router;
