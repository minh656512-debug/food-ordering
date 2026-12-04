import { ok } from "../../common/utils/apiResponse.js";
import asyncHandler from "../../common/utils/asyncHandler.js";
import { parseId } from "../menu/dish.schema.js";
import * as shopService from "./shop.service.js";

export const register = asyncHandler(async (req, res) => {
    const data = await shopService.registerShop(req.user.accountId, req.body);
    res.status(201).json(ok(data, "Đăng ký cửa hàng thành công, vui lòng chờ quản trị viên duyệt"));
});


export const getAll = asyncHandler(async (req, res) => {
    res.json(ok(await shopService.searchShops(req.query)));
});

export const getById = asyncHandler(async (req, res) => {
    res.json(ok(await shopService.getShopDetail(parseId(req.params.id, "Mã cửa hàng"))));
});

// ---- Người bán quản lý cửa hàng của mình ----
export const getMine = asyncHandler(async (req, res) => {
    res.json(ok(await shopService.getMyShop(req.user.accountId)));
});

export const updateMine = asyncHandler(async (req, res) => {
    const data = await shopService.updateMyShop(req.user.accountId, req.body);
    res.json(ok(data, "Cập nhật cửa hàng thành công"));
});

export const changeMineStatus = asyncHandler(async (req, res) => {
    const data = await shopService.changeMyShopStatus(req.user.accountId, req.body.status);
    res.json(ok(data, data.status === "OPEN" ? "Cửa hàng đã mở cửa" : "Cửa hàng đã đóng cửa"));
});
