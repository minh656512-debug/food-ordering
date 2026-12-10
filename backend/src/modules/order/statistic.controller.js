import { ok } from "../../common/utils/apiResponse.js";
import asyncHandler from "../../common/utils/asyncHandler.js";
import { getCurrentSellerId } from "../../common/utils/currentUser.js";
import { parseId } from "./order.schema.js";
import * as statisticService from "./statistic.service.js";

export const shopRevenue = asyncHandler(async (req, res) => {
    const sellerId = await getCurrentSellerId(req);
    const data = await statisticService.getShopRevenue(
        sellerId,
        parseId(req.params.shopId, "Mã cửa hàng"),
        req.query
    );
    res.json(ok(data));
});

export const exportShopRevenue = asyncHandler(async (req, res) => {
    const sellerId = await getCurrentSellerId(req);
    const { buffer, fileName } = await statisticService.exportShopRevenue(sellerId, req.query);
    res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    res.setHeader("Cache-Control", "no-store");
    res.status(200).send(buffer);
});

export const system = asyncHandler(async (req, res) => {
    res.json(ok(await statisticService.getSystemStatistics(req.query)));
});

export const adminRevenue = asyncHandler(async (req, res) => {
    res.json(ok(await statisticService.getAdminRevenueStats(req.query)));
});

export const adminOrders = asyncHandler(async (req, res) => {
    res.json(ok(await statisticService.getAdminOrderStats(req.query)));
});

export const adminStores = asyncHandler(async (req, res) => {
    res.json(ok(await statisticService.getAdminStoreStats(req.query)));
});

export const adminUsers = asyncHandler(async (req, res) => {
    res.json(ok(await statisticService.getAdminUserStats(req.query)));
});

export const adminPayments = asyncHandler(async (req, res) => {
    res.json(ok(await statisticService.getAdminPaymentStats(req.query)));
});

export const adminTopStores = asyncHandler(async (req, res) => {
    res.json(ok(await statisticService.getAdminTopStores(req.query)));
});

export const adminRecentOrders = asyncHandler(async (req, res) => {
    res.json(ok(await statisticService.getAdminRecentOrders(req.query)));
});

export const adminCommission = asyncHandler(async (req, res) => {
    res.json(ok(await statisticService.getAdminCommissionStats(req.query)));
});

export const adminCommissionStores = asyncHandler(async (req, res) => {
    res.json(ok(await statisticService.getAdminStoreCommissions(req.query)));
});

export const adminCommissionOrders = asyncHandler(async (req, res) => {
    res.json(ok(await statisticService.getAdminOrderCommissions(req.query)));
});

export const exportSystemStatistics = asyncHandler(async (req, res) => {
    const { buffer, fileName } = await statisticService.exportSystemStatisticsExcel(req.query);
    res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    res.setHeader("Cache-Control", "no-store");
    res.status(200).send(buffer);
});
