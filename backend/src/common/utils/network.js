import os from "node:os";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

const VIRTUAL_ADAPTER_PATTERN =
    /(vethernet|wsl|hyper-v|virtualbox|vmware|docker|loopback|tailscale|zerotier|radmin|hamachi|vboxnet|virbr)/i;

const PHYSICAL_ADAPTER_PATTERN = /^(wi-?fi|wlan|ethernet|eth\d*|en\d+)/i;

const normalizeHostname = (hostname) =>
    String(hostname || "")
        .trim()
        .toLowerCase()
        .replace(/^\[|\]$/g, "");

/**
 * Kiểm tra hostname có phải địa chỉ loopback (localhost / 127.0.0.1 / ::1) không.
 */
export const isLoopbackHost = (hostname) => {
    const normalized = normalizeHostname(hostname);
    return LOOPBACK_HOSTS.has(normalized);
};

/**
 * Kiểm tra chặt chẽ địa chỉ IPv4 có nằm trong dải mạng nội bộ RFC1918 không:
 * - 10.0.0.0/8
 * - 172.16.0.0/12 (172.16.0.0 - 172.31.255.255)
 * - 192.168.0.0/16
 */
export const isPrivateLanIpv4 = (hostname) => {
    const raw = String(hostname || "").trim();
    if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(raw)) return false;

    const parts = raw.split(".").map((segment) => {
        if (segment.length > 1 && segment.startsWith("0")) return Number.NaN;
        return Number(segment);
    });

    if (parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;

    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    return false;
};

/**
 * Lấy danh sách địa chỉ IPv4 mạng LAN của máy hiện tại, ưu tiên card mạng vật lý
 * (Wi-Fi / Ethernet) và dải RFC1918 lên đầu, loại bỏ loopback (127.*) và link-local (169.254.*).
 */
export const getLanIPv4Addresses = (interfaces = os.networkInterfaces()) => {
    const candidates = [];
    const seen = new Set();

    for (const [name, list] of Object.entries(interfaces || {})) {
        if (!Array.isArray(list)) continue;
        for (const info of list) {
            if (!info) continue;
            const isIpv4 = info.family === "IPv4" || info.family === 4;
            if (!isIpv4 || info.internal) continue;

            const address = String(info.address || "").trim();
            if (!address || address.startsWith("127.") || address.startsWith("169.254.")) continue;
            if (seen.has(address)) continue;
            seen.add(address);

            const isVirtual = VIRTUAL_ADAPTER_PATTERN.test(name);
            const isPhysical = !isVirtual && PHYSICAL_ADAPTER_PATTERN.test(name);
            const isPrivate = isPrivateLanIpv4(address);

            let rank = 100;
            if (isPhysical && isPrivate) rank = 0;
            else if (!isVirtual && isPrivate) rank = 10;
            else if (isPhysical) rank = 20;
            else if (!isVirtual) rank = 30;
            else if (isPrivate) rank = 50;
            else rank = 60;

            candidates.push({ address, name, rank });
        }
    }

    candidates.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
    return candidates.map((item) => item.address);
};
