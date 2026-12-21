import "dotenv/config";

// Đọc và kiểm tra biến môi trường một lần duy nhất.
// Các file khác import `env` từ đây, không đọc process.env trực tiếp.
const required = ["DATABASE_URL", "JWT_SECRET"];
const missing = required.filter((name) => !process.env[name]);

if (missing.length > 0) {
    throw new Error(`Thiếu biến môi trường trong file .env: ${missing.join(", ")}`);
}

const parseList = (value) =>
    String(value || "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);

const clientUrl = (process.env.CLIENT_URL || "http://localhost:5173").trim();
const clientUrls = Array.from(new Set([clientUrl, ...parseList(process.env.CLIENT_URLS)]));

export const env = Object.freeze({
    host: (process.env.HOST || "0.0.0.0").trim(),
    port: Number(process.env.PORT) || 5001,
    clientUrl,
    clientUrls,
    allowLanOrigins: process.env.ALLOW_LAN_ORIGINS !== "false",
    serveFrontend:
        process.env.SERVE_FRONTEND === "true" || process.argv.includes("--serve-frontend"),
    jwtSecret: process.env.JWT_SECRET,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || "1d"
});
