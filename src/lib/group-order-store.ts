import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";

export interface GroupOrderItem {
    id: string;
    member_name: string;
    dish_id: string; // external_id
    dish_name: string;
    unit_price: number;
    quantity: number;
    diet_type: string;
    added_at: string;
}

export interface GroupOrderSession {
    code: string;
    host_user_id: string;
    host_name: string;
    city: string;
    restaurant_external_id: string;
    restaurant_name: string;
    created_at: string;
    expires_at: string;
    items: GroupOrderItem[];
}

const GROUP_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const DATA_FILE = path.join(process.cwd(), ".data", "group-orders.json");

const globalForGroups = globalThis as unknown as {
    __twiggyGroupOrders?: Map<string, GroupOrderSession>;
};

function loadFromDisk(): Map<string, GroupOrderSession> {
    const map = new Map<string, GroupOrderSession>();
    try {
        if (fs.existsSync(DATA_FILE)) {
            const raw = JSON.parse(fs.readFileSync(DATA_FILE, "utf8")) as GroupOrderSession[];
            if (Array.isArray(raw)) {
                for (const session of raw) {
                    if (session?.code && new Date(session.expires_at).getTime() > Date.now()) {
                        map.set(session.code.toUpperCase(), session);
                    }
                }
            }
        }
    } catch {
        // Safe fallback to empty in-memory map on read-only filesystems
    }
    return map;
}

function getStore(): Map<string, GroupOrderSession> {
    if (!globalForGroups.__twiggyGroupOrders) {
        globalForGroups.__twiggyGroupOrders = loadFromDisk();
    }
    return globalForGroups.__twiggyGroupOrders;
}

function persistToDisk(store: Map<string, GroupOrderSession>) {
    try {
        const dir = path.dirname(DATA_FILE);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        const active = Array.from(store.values()).filter(
            (s) => new Date(s.expires_at).getTime() > Date.now()
        );
        fs.writeFileSync(DATA_FILE, JSON.stringify(active, null, 2), "utf8");
    } catch {
        // Gracefully ignore on read-only serverless environments
    }
}

function generateShareCode(): string {
    return randomBytes(3).toString("hex").toUpperCase();
}

export function createGroupOrder(params: {
    host_user_id: string;
    host_name: string;
    city: string;
    restaurant_external_id: string;
    restaurant_name: string;
}): GroupOrderSession {
    const store = getStore();
    let code = generateShareCode();
    while (store.has(code)) {
        code = generateShareCode();
    }

    const now = Date.now();
    const session: GroupOrderSession = {
        code,
        host_user_id: params.host_user_id,
        host_name: params.host_name.trim() || "Host",
        city: params.city,
        restaurant_external_id: params.restaurant_external_id,
        restaurant_name: params.restaurant_name,
        created_at: new Date(now).toISOString(),
        expires_at: new Date(now + GROUP_TTL_MS).toISOString(),
        items: [],
    };

    store.set(code, session);
    persistToDisk(store);
    return session;
}

export function getGroupOrder(code: string): GroupOrderSession | null {
    const store = getStore();
    const key = code.trim().toUpperCase();
    const session = store.get(key);
    if (!session) return null;
    if (new Date(session.expires_at).getTime() <= Date.now()) {
        store.delete(key);
        persistToDisk(store);
        return null;
    }
    return session;
}

export function addGroupOrderItem(
    code: string,
    item: Omit<GroupOrderItem, "id" | "added_at">
): GroupOrderSession | null {
    const store = getStore();
    const session = getGroupOrder(code);
    if (!session) return null;

    const existing = session.items.find(
        (it) =>
            it.dish_id === item.dish_id &&
            it.member_name.toLowerCase() === item.member_name.trim().toLowerCase()
    );

    if (existing) {
        existing.quantity = Math.min(20, existing.quantity + item.quantity);
    } else {
        session.items.push({
            ...item,
            member_name: item.member_name.trim() || "Friend",
            id: randomBytes(4).toString("hex"),
            added_at: new Date().toISOString(),
        });
    }

    store.set(session.code, session);
    persistToDisk(store);
    return session;
}

export function removeGroupOrderItem(
    code: string,
    itemId: string
): GroupOrderSession | null {
    const store = getStore();
    const session = getGroupOrder(code);
    if (!session) return null;

    session.items = session.items.filter((it) => it.id !== itemId);
    store.set(session.code, session);
    persistToDisk(store);
    return session;
}
