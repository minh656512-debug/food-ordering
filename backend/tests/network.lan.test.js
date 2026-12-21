import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import express from "express";

process.env.DATABASE_URL ??= "mysql://u:p@localhost:3306/x";
process.env.JWT_SECRET ??= "test-secret-lan";

const { getLanIPv4Addresses, isLoopbackHost, isPrivateLanIpv4 } = await import(
    "../src/common/utils/network.js"
);
const { isAllowedOrigin } = await import("../src/config/cors.js");
const { default: app, attachFrontendSpa } = await import("../src/app.js");

let server;
let baseUrl;

before(
    () =>
        new Promise((resolve) => {
            server = app.listen(0, "0.0.0.0", () => {
                const addr = server.address();
                baseUrl = `http://127.0.0.1:${addr.port}`;
                resolve();
            });
        })
);

after(
    () =>
        new Promise((resolve) => {
            server.close(() => resolve());
        })
);

test("isLoopbackHost nhận diện đúng localhost / 127.0.0.1 / ::1", () => {
    assert.equal(isLoopbackHost("localhost"), true);
    assert.equal(isLoopbackHost("LOCALHOST"), true);
    assert.equal(isLoopbackHost("127.0.0.1"), true);
    assert.equal(isLoopbackHost("::1"), true);
    assert.equal(isLoopbackHost("[::1]"), true);
    assert.equal(isLoopbackHost("192.168.1.253"), false);
    assert.equal(isLoopbackHost("example.com"), false);
});

test("isPrivateLanIpv4 chỉ chấp nhận đúng dải RFC1918", () => {
    assert.equal(isPrivateLanIpv4("10.0.0.1"), true);
    assert.equal(isPrivateLanIpv4("10.255.255.254"), true);
    assert.equal(isPrivateLanIpv4("172.16.0.10"), true);
    assert.equal(isPrivateLanIpv4("172.31.255.254"), true);
    assert.equal(isPrivateLanIpv4("192.168.0.1"), true);
    assert.equal(isPrivateLanIpv4("192.168.1.253"), true);

    // Từ chối ngoài dải hoặc sai định dạng
    assert.equal(isPrivateLanIpv4("172.15.255.255"), false);
    assert.equal(isPrivateLanIpv4("172.32.0.1"), false);
    assert.equal(isPrivateLanIpv4("192.168.999.1"), false);
    assert.equal(isPrivateLanIpv4("192.168.01.1"), false);
    assert.equal(isPrivateLanIpv4("192.168.1.1.evil.com"), false);
    assert.equal(isPrivateLanIpv4("8.8.8.8"), false);
    assert.equal(isPrivateLanIpv4("169.254.1.2"), false);
    assert.equal(isPrivateLanIpv4("127.0.0.1"), false);
});

test("getLanIPv4Addresses ưu tiên card vật lý (Wi-Fi/Ethernet) và lọc loopback/link-local", () => {
    const fakeInterfaces = {
        Loopback: [{ family: "IPv4", address: "127.0.0.1", internal: true }],
        "vEthernet (WSL)": [{ family: "IPv4", address: "172.25.16.1", internal: false }],
        "Link-Local": [{ family: "IPv4", address: "169.254.10.20", internal: false }],
        "IPv6-Only": [{ family: "IPv6", address: "fe80::1", internal: false }],
        "VMware Network Adapter": [{ family: "IPv4", address: "192.168.56.1", internal: false }],
        "Wi-Fi": [{ family: "IPv4", address: "192.168.1.253", internal: false }],
        Ethernet: [{ family: "IPv4", address: "10.0.0.15", internal: false }]
    };

    const ips = getLanIPv4Addresses(fakeInterfaces);
    assert.deepEqual(ips.slice(0, 2), ["10.0.0.15", "192.168.1.253"]);
    assert.equal(ips.includes("127.0.0.1"), false);
    assert.equal(ips.includes("169.254.10.20"), false);
    assert.equal(ips.includes("172.25.16.1"), true);
    assert.equal(ips.includes("192.168.56.1"), true);
});

test("isAllowedOrigin hỗ trợ localhost, dải LAN RFC1918, .local và chặn domain lạ", () => {
    const lanConfig = {
        clientUrl: "http://localhost:5173",
        clientUrls: ["http://localhost:5173", "https://custom.example.com"],
        allowLanOrigins: true
    };
    const fakeLanIps = ["192.168.1.253"];

    assert.equal(isAllowedOrigin(undefined, lanConfig, fakeLanIps), true);
    assert.equal(isAllowedOrigin("http://localhost:5173", lanConfig, fakeLanIps), true);
    assert.equal(isAllowedOrigin("https://custom.example.com", lanConfig, fakeLanIps), true);
    assert.equal(isAllowedOrigin("http://192.168.1.253:5173", lanConfig, fakeLanIps), true);
    assert.equal(isAllowedOrigin("http://10.0.0.5:5173", lanConfig, fakeLanIps), true);
    assert.equal(isAllowedOrigin("http://172.16.0.10:5173", lanConfig, fakeLanIps), true);
    assert.equal(isAllowedOrigin("http://172.31.255.254:5173", lanConfig, fakeLanIps), true);
    assert.equal(isAllowedOrigin("http://my-pc.local:5173", lanConfig, fakeLanIps), true);

    assert.equal(isAllowedOrigin("https://evil.com", lanConfig, fakeLanIps), false);
    assert.equal(isAllowedOrigin("http://192.168.1.1.evil.com", lanConfig, fakeLanIps), false);
    assert.equal(isAllowedOrigin("http://172.32.0.1:5173", lanConfig, fakeLanIps), false);
    assert.equal(isAllowedOrigin("http://192.168.999.1:5173", lanConfig, fakeLanIps), false);
    assert.equal(isAllowedOrigin("ftp://192.168.1.253:5173", lanConfig, fakeLanIps), false);

    // Tắt ALLOW_LAN_ORIGINS chỉ còn danh sách tường minh
    const strictConfig = { ...lanConfig, allowLanOrigins: false };
    assert.equal(isAllowedOrigin("http://192.168.1.253:5173", strictConfig, fakeLanIps), false);
    assert.equal(isAllowedOrigin("https://custom.example.com", strictConfig, fakeLanIps), true);
});

test("HTTP LAN CORS và helmet headers tương thích truy cập HTTP nội bộ", async () => {
    const lanRes = await fetch(`${baseUrl}/api/v1/health`, {
        headers: { Origin: "http://192.168.1.253:5173" }
    });
    assert.equal(lanRes.status, 200);
    assert.equal(lanRes.headers.get("access-control-allow-origin"), "http://192.168.1.253:5173");
    assert.equal(lanRes.headers.get("access-control-allow-credentials"), "true");
    assert.equal(lanRes.headers.get("content-security-policy"), null);
    assert.equal(lanRes.headers.get("strict-transport-security"), null);

    const evilRes = await fetch(`${baseUrl}/api/v1/health`, {
        headers: { Origin: "https://evil.example" }
    });
    assert.equal(evilRes.status, 200);
    assert.equal(evilRes.headers.get("access-control-allow-origin"), null);
});

test("attachFrontendSpa phục vụ SPA fallback an toàn với Express 5 và giữ 404 cho /api và tệp tĩnh thiếu", async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "foodorder-spa-"));
    fs.writeFileSync(path.join(tempDir, "index.html"), "<html><body>SPA_OK</body></html>");

    const spaApp = express();
    spaApp.get("/api/v1/health", (req, res) => res.json({ ok: true }));
    const attached = attachFrontendSpa(spaApp, tempDir);
    assert.equal(attached, true);
    spaApp.use((req, res) => res.status(404).json({ notFound: true }));

    const spaServer = await new Promise((resolve) => {
        const s = spaApp.listen(0, "127.0.0.1", () => resolve(s));
    });

    try {
        const port = spaServer.address().port;
        const routeRes = await fetch(`http://127.0.0.1:${port}/restaurants/1`);
        assert.equal(routeRes.status, 200);
        assert.match(await routeRes.text(), /SPA_OK/);

        const apiRes = await fetch(`http://127.0.0.1:${port}/api/v1/nonexistent`);
        assert.equal(apiRes.status, 404);

        const missingAssetRes = await fetch(`http://127.0.0.1:${port}/missing-script.js`);
        assert.equal(missingAssetRes.status, 404);
    } finally {
        await new Promise((resolve) => spaServer.close(() => resolve()));
        fs.rmSync(tempDir, { recursive: true, force: true });
    }
});
