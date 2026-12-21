import { Router } from "express";
import { ok } from "../utils/apiResponse.js";
import { verifyToken } from "../utils/jwt.js";
import { getClientCount, registerClient } from "./realtimeHub.js";

const router = Router();

const extractOptionalToken = (req) => {
    const header = String(req.headers.authorization || "");
    const [scheme, headerToken] = header.split(" ");
    if (scheme === "Bearer" && headerToken) return headerToken.trim();
    if (typeof req.query?.token === "string" && req.query.token.trim()) {
        return req.query.token.trim();
    }
    return null;
};

router.get("/stream", (req, res) => {
    let accountId = null;
    let role = null;

    const token = extractOptionalToken(req);
    if (token) {
        try {
            const payload = verifyToken(token);
            accountId = payload?.accountId ?? null;
            role = payload?.role ?? null;
        } catch {
            // Token hết hạn hoặc không hợp lệ -> hạ xuống kết nối ẩn danh (chỉ nhận sự kiện public)
            accountId = null;
            role = null;
        }
    }

    const clientTabId = req.headers["x-realtime-client-id"] || req.query?.clientId || null;

    req.setTimeout?.(0);
    res.setTimeout?.(0);

    const cleanup = registerClient({ res, accountId, role, clientTabId });
    req.on("close", cleanup);
    res.on("close", cleanup);
});

router.get("/status", (req, res) => {
    res.json(ok({ connectedClients: getClientCount() }));
});

export default router;
