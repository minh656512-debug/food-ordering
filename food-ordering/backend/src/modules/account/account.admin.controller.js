import { ok } from "../../common/utils/apiResponse.js";
import asyncHandler from "../../common/utils/asyncHandler.js";
import { parseId } from "../order/order.schema.js";
import * as accountAdminService from "./account.admin.service.js";

export const list = asyncHandler(async (req, res) => {
    res.json(ok(await accountAdminService.listAccounts(req.query)));
});

export const lock = asyncHandler(async (req, res) => {
    const data = await accountAdminService.lockAccount(
        req.user.accountId,
        parseId(req.params.id, "Mã tài khoản")
    );
    res.json(ok(data, "Đã khóa tài khoản"));
});

export const unlock = asyncHandler(async (req, res) => {
    const data = await accountAdminService.unlockAccount(parseId(req.params.id, "Mã tài khoản"));
    res.json(ok(data, "Đã mở khóa tài khoản"));
});
