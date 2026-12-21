import { ok } from "../../common/utils/apiResponse.js";
import asyncHandler from "../../common/utils/asyncHandler.js";
import { parseId } from "../order/order.schema.js";
import * as sellerAdminService from "./seller.admin.service.js";

export const listAll = asyncHandler(async (req, res) => {
    res.json(ok(await sellerAdminService.listAllSellers(req.query)));
});

export const listPending = asyncHandler(async (req, res) => {
    res.json(ok(await sellerAdminService.listPendingSellers(req.query)));
});

export const approve = asyncHandler(async (req, res) => {
    const data = await sellerAdminService.approveSeller(parseId(req.params.id, "Mã người bán"));
    res.json(ok(data, "Đã duyệt người bán và cửa hàng"));
});

export const reject = asyncHandler(async (req, res) => {
    const data = await sellerAdminService.rejectSeller(
        parseId(req.params.id, "Mã người bán"),
        req.body.reason
    );
    res.json(ok(data, "Đã từ chối người bán"));
});
