import { getLanIPv4Addresses, isLoopbackHost, isPrivateLanIpv4 } from "../common/utils/network.js";
import { env } from "./env.js";

/**
 * Kiểm tra Origin có được phép gọi API hay không.
 * Hỗ trợ cấu hình tường minh (CLIENT_URL / CLIENT_URLS) và các địa chỉ mạng LAN khi ALLOW_LAN_ORIGINS != false.
 */
export const isAllowedOrigin = (origin, config = env, lanIps = null) => {
    if (!origin) return true;

    const allowedList = Array.isArray(config.clientUrls)
        ? config.clientUrls
        : [config.clientUrl].filter(Boolean);

    if (allowedList.includes("*") || allowedList.includes(origin)) {
        return true;
    }

    if (!config.allowLanOrigins) {
        return false;
    }

    let parsed;
    try {
        parsed = new URL(origin);
    } catch {
        return false;
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return false;
    }

    const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (isLoopbackHost(hostname) || isPrivateLanIpv4(hostname) || hostname.endsWith(".local")) {
        return true;
    }

    const activeLanIps = lanIps ?? getLanIPv4Addresses();
    return activeLanIps.includes(hostname);
};

// Cho phép frontend (mặc định http://localhost:5173 và các thiết bị trong cùng mạng LAN) gọi API.
export const corsOptions = {
    origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Realtime-Client-Id"],
    exposedHeaders: ["Content-Disposition"]
};
