const HEARTBEAT_INTERVAL_MS = 25_000;

const clients = new Map();
let clientSeq = 0;
let eventSeq = 0;
let heartbeatTimer = null;

const safeWrite = (res, payload) => {
    try {
        if (res.writableEnded || res.destroyed) return false;
        res.write(payload);
        return true;
    } catch {
        return false;
    }
};

const ensureHeartbeat = () => {
    if (heartbeatTimer || clients.size === 0) return;
    heartbeatTimer = setInterval(() => {
        const frame = `: ping ${Date.now()}\n\n`;
        for (const [id, client] of clients.entries()) {
            if (!safeWrite(client.res, frame)) {
                clients.delete(id);
            }
        }
        if (clients.size === 0) {
            stopHeartbeat();
        }
    }, HEARTBEAT_INTERVAL_MS);
    heartbeatTimer.unref?.();
};

const stopHeartbeat = () => {
    if (!heartbeatTimer) return;
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
};

/**
 * Kiểm tra một client SSE có được phép nhận sự kiện theo phạm vi RBAC hay không.
 */
export const shouldDeliver = (client, event) => {
    if (!client || !event) return false;
    const scope = event.scope || "public";

    if (scope === "public") return true;

    const targetAccountIds = Array.isArray(event.targetAccountIds)
        ? event.targetAccountIds.filter((id) => id !== null && id !== undefined).map(Number)
        : [];
    const targetRoles = Array.isArray(event.targetRoles) ? event.targetRoles : [];

    if (scope === "account") {
        return Boolean(
            client.accountId !== null &&
                client.accountId !== undefined &&
                targetAccountIds.includes(Number(client.accountId))
        );
    }

    if (scope === "roles") {
        const roleMatch = Boolean(client.role && targetRoles.includes(client.role));
        const accountMatch = Boolean(
            client.accountId !== null &&
                client.accountId !== undefined &&
                targetAccountIds.includes(Number(client.accountId))
        );
        return roleMatch || accountMatch;
    }

    return false;
};

/**
 * Đăng ký một kết nối SSE mới và trả về hàm cleanup idempotent.
 */
export const registerClient = ({ res, accountId = null, role = null, clientTabId = null }) => {
    const clientId = `sse_${++clientSeq}`;

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.status(200);
    res.flushHeaders?.();

    const normalizedAccountId =
        accountId !== null && accountId !== undefined && Number.isFinite(Number(accountId))
            ? Number(accountId)
            : null;

    clients.set(clientId, {
        id: clientId,
        res,
        accountId: normalizedAccountId,
        role: role || null,
        clientTabId: clientTabId || null
    });

    ensureHeartbeat();

    const connectedPayload = {
        clientId,
        role: role || null,
        authenticated: Boolean(normalizedAccountId),
        timestamp: new Date().toISOString()
    };
    safeWrite(res, `event: connected\ndata: ${JSON.stringify(connectedPayload)}\n\n`);

    let cleaned = false;
    return () => {
        if (cleaned) return;
        cleaned = true;
        clients.delete(clientId);
        if (clients.size === 0) {
            stopHeartbeat();
        }
    };
};

/**
 * Phát sự kiện realtime nhẹ (chỉ metadata topic) tới các client phù hợp RBAC.
 */
export const publishRealtimeEvent = ({
    topics = [],
    action = "data.updated",
    label = "",
    scope = "public",
    targetRoles = [],
    targetAccountIds = [],
    actorAccountId = null,
    actorClientId = null,
    meta = null
} = {}) => {
    const eventId = ++eventSeq;
    const event = {
        id: eventId,
        topics: Array.isArray(topics) ? topics : [topics].filter(Boolean),
        action,
        label,
        actorAccountId: actorAccountId ?? null,
        actorClientId: actorClientId || null,
        meta: meta || null,
        timestamp: new Date().toISOString()
    };

    const envelope = { ...event, scope, targetRoles, targetAccountIds };
    const frame = `id: ${eventId}\nevent: update\ndata: ${JSON.stringify(event)}\n\n`;

    let deliveredCount = 0;
    for (const [id, client] of clients.entries()) {
        if (!shouldDeliver(client, envelope)) continue;
        if (safeWrite(client.res, frame)) {
            deliveredCount += 1;
        } else {
            clients.delete(id);
        }
    }

    if (clients.size === 0) {
        stopHeartbeat();
    }

    return { event, deliveredCount };
};

export const getClientCount = () => clients.size;

export const closeAllClients = () => {
    for (const [id, client] of clients.entries()) {
        try {
            if (!client.res.writableEnded && !client.res.destroyed) {
                client.res.end();
            }
        } catch {
            // Bỏ qua lỗi đóng socket
        }
        clients.delete(id);
    }
    stopHeartbeat();
};
