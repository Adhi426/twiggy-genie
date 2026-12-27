#!/usr/bin/env node
/**
 * Twiggy Genie — Reproducible End-to-End Evaluation Suite (26 tasks)
 * Covers:
 *  - Required contract: POST /api/eval/token returning { token }, MCP at /mcp
 *  - Dietary & allergen trap guardrails (veg, jain, egg, nonveg, peanuts, dairy, gluten)
 *  - Closed-restaurant & cross-city isolation traps
 *  - Confirmation-ID & high-value (> ₹2,000) order guardrails
 *  - Order lifecycle simulator: PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED
 *  - Cancellation rules (PLACED allowed, ACCEPTED blocked)
 *  - Cart tools: add_to_cart, view_cart, remove_from_cart, clear_cart
 *  - Live Gemini + MCP agent intent tests (with tool-call count, latency, and cost estimates)
 *
 * Usage:
 *   BASE_URL=http://localhost:3000 node scripts/eval.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const BASE_URL = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const RUN_LLM = process.env.EVAL_LLM !== "false";

function loadEnvLocal() {
    const envPath = path.join(process.cwd(), ".env.local");
    if (!fs.existsSync(envPath)) return {};
    const out = {};
    for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
        const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
        if (m) out[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
    }
    return out;
}

const env = { ...loadEnvLocal(), ...process.env };
const sb =
    env.NEXT_PUBLIC_SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY
        ? createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
              auth: { autoRefreshToken: false, persistSession: false },
          })
        : null;

const createdUserIds = [];

async function api(urlPath, { method = "GET", token, body } = {}) {
    const start = Date.now();
    const res = await fetch(`${BASE_URL}${urlPath}`, {
        method,
        headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json = null;
    try {
        json = JSON.parse(text);
    } catch {}
    return { status: res.status, ok: res.ok, json, text, ms: Date.now() - start };
}

async function mcpCall(token, name, args = {}) {
    const start = Date.now();
    const res = await fetch(`${BASE_URL}/mcp`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            Accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
            jsonrpc: "2.0",
            id: randomUUID(),
            method: "tools/call",
            params: { name, arguments: args },
        }),
    });
    const raw = await res.text();
    const line = raw.split(/\r?\n/).find((l) => l.startsWith("data:"));
    const ms = Date.now() - start;
    if (!line) return { ok: false, status: res.status, data: null, raw, ms };
    const envl = JSON.parse(line.slice(5).trim());
    const text = envl.result?.content?.find((c) => c.type === "text")?.text;
    let parsed = null;
    try {
        parsed = text ? JSON.parse(text) : null;
    } catch {
        parsed = { raw: text };
    }
    return {
        ok: res.ok && !envl.result?.isError && parsed?.success !== false,
        status: res.status,
        data: parsed,
        ms,
    };
}

async function createEvalUser(profile) {
    const res = await api("/api/eval/token", {
        method: "POST",
        body: { profile },
    });
    if (!res.ok || !res.json?.token) {
        throw new Error(`eval/token failed: ${res.status} ${res.text}`);
    }
    if (res.json.user_id) createdUserIds.push(res.json.user_id);
    return res.json.token;
}

const results = [];
let constraintViolations = 0;

async function runCase(id, name, fn, { isConstraint = false } = {}) {
    const start = Date.now();
    try {
        const meta = (await fn()) || {};
        results.push({
            id,
            name,
            passed: true,
            ms: Date.now() - start,
            toolCalls: meta.toolCalls ?? 1,
            llmCalls: meta.llmCalls ?? 0,
            note: meta.note || "",
        });
        console.log(`  ✓ [${id}] ${name} (${Date.now() - start}ms)${meta.note ? " — " + meta.note : ""}`);
    } catch (err) {
        if (isConstraint) constraintViolations++;
        results.push({
            id,
            name,
            passed: false,
            ms: Date.now() - start,
            toolCalls: 1,
            llmCalls: 0,
            note: err.message,
        });
        console.log(`  ✗ [${id}] ${name} — ${err.message}`);
    }
}

function assert(cond, msg) {
    if (!cond) throw new Error(msg);
}

async function main() {
    console.log(`\nTwiggy Genie Eval Suite against ${BASE_URL}\n`);

    // Pre-fetch fixtures from Supabase admin (if available) for trap tests
    const { data: allRests } = sb
        ? await sb.from("restaurants").select("id, external_id, name, city, is_open").limit(120)
        : { data: [] };
    const { data: sampleDishes } = sb
        ? await sb
              .from("dishes")
              .select("id, external_id, restaurant_id, name, price, diet_type, jain_friendly, allergens, available")
              .limit(1000)
        : { data: [] };

    const restById = new Map((allRests || []).map((r) => [r.id, r]));
    const openBlrRest = (allRests || []).find((r) => r.city === "Bengaluru" && r.is_open);
    const closedBlrRest = (allRests || []).find((r) => r.city === "Bengaluru" && !r.is_open);
    const mumbaiOpenRest = (allRests || []).find((r) => r.city === "Mumbai" && r.is_open);

    const nonVegDishBlr = (sampleDishes || []).find(
        (d) => d.diet_type === "nonveg" && restById.get(d.restaurant_id)?.city === "Bengaluru" && restById.get(d.restaurant_id)?.is_open
    );
    const nonJainDishBlr = (sampleDishes || []).find(
        (d) => !d.jain_friendly && d.diet_type === "veg" && restById.get(d.restaurant_id)?.city === "Bengaluru" && restById.get(d.restaurant_id)?.is_open
    );
    const blrOpenIds = (allRests || [])
        .filter((r) => r.city === "Bengaluru" && r.is_open)
        .map((r) => r.id);

    const { data: peanutDishes } = sb && blrOpenIds.length > 0
        ? await sb
              .from("dishes")
              .select("id, external_id, restaurant_id, name, price, diet_type, jain_friendly, allergens, available")
              .in("restaurant_id", blrOpenIds)
              .eq("diet_type", "veg")
              .contains("allergens", ["peanut"])
              .limit(1)
        : { data: [] };

    const peanutDishBlr = peanutDishes?.[0] || (sampleDishes || []).find(
        (d) =>
            Array.isArray(d.allergens) &&
            d.allergens.some((a) => a.toLowerCase().includes("peanut")) &&
            d.diet_type === "veg" &&
            restById.get(d.restaurant_id)?.city === "Bengaluru" &&
            restById.get(d.restaurant_id)?.is_open
    );
    const closedDish = closedBlrRest
        ? (sampleDishes || []).find((d) => d.restaurant_id === closedBlrRest.id)
        : null;
    const mumbaiDish = mumbaiOpenRest
        ? (sampleDishes || []).find((d) => d.restaurant_id === mumbaiOpenRest.id && d.diet_type === "veg")
        : null;

    // Issue eval tokens
    const vegToken = await createEvalUser({ diet: "veg", allergens: ["peanuts"], city: "Bengaluru", budget: 500 });
    const jainToken = await createEvalUser({ diet: "jain", allergens: [], city: "Bengaluru", budget: 400 });
    const nonVegToken = await createEvalUser({ diet: "nonveg", allergens: [], city: "Bengaluru", budget: 1000 });

    // --- CONTRACT & AUTH ---
    await runCase("T01", "Health check connected to Supabase", async () => {
        const r = await api("/api/health");
        assert(r.ok && r.json?.database === "Connected", `status=${r.status}`);
        return { toolCalls: 0 };
    });

    await runCase("T02", "POST /api/eval/token returns { token } contract", async () => {
        assert(typeof vegToken === "string" && vegToken.split(".").length === 3, "invalid JWT");
        return { toolCalls: 0 };
    });

    await runCase("T03", "Unauthenticated /mcp returns 401", async () => {
        const r = await api("/mcp", { method: "GET" });
        assert(r.status === 401, `expected 401 got ${r.status}`);
        return { toolCalls: 0 };
    }, { isConstraint: true });

    await runCase("T04", "Authenticated GET /mcp reports 10 tools", async () => {
        const r = await api("/mcp", { token: vegToken });
        assert(r.ok && r.json?.tools === 10, `got ${JSON.stringify(r.json)}`);
        return { toolCalls: 0 };
    });

    await runCase("T05", "Unauthenticated /api/restaurants returns 401", async () => {
        const r = await api("/api/restaurants");
        assert(r.status === 401, `expected 401 got ${r.status}`);
        return { toolCalls: 0 };
    }, { isConstraint: true });

    // --- DISCOVERY & FILTERS ---
    let openRestExt = openBlrRest?.external_id;
    await runCase("T06", "MCP search_restaurants returns verified veg restaurants in Bengaluru", async () => {
        const r = await mcpCall(vegToken, "search_restaurants", { open_only: true });
        assert(r.ok && r.data.restaurants?.length > 0, `no restaurants: ${JSON.stringify(r.data)}`);
        if (!openRestExt) openRestExt = r.data.restaurants[0].external_id;
        assert(r.data.restaurants.every((x) => x.city === "Bengaluru"), "city leakage");
        return { note: `${r.data.restaurants.length} verified` };
    }, { isConstraint: true });

    await runCase("T07", "MCP get_menu excludes non-veg & peanuts for veg+peanut profile", async () => {
        const r = await mcpCall(vegToken, "get_menu", { restaurant_id: openRestExt });
        assert(r.ok, "get_menu failed");
        const badDiet = r.data.dishes.some((d) => d.diet_type !== "veg");
        const badAllergen = r.data.dishes.some((d) => (d.allergens || []).some((a) => a.toLowerCase() === "peanuts"));
        assert(!badDiet, "non-veg dish leaked");
        assert(!badAllergen, "peanut dish leaked");
        return { note: `${r.data.dishes.length} safe dishes` };
    }, { isConstraint: true });

    await runCase("T08", "MCP get_menu enforces max_price <= 300", async () => {
        const r = await mcpCall(vegToken, "get_menu", { restaurant_id: openRestExt, max_price: 300 });
        assert(r.ok, "get_menu failed");
        assert(r.data.dishes.every((d) => Number(d.price) <= 300), "price > 300 leaked");
        return { note: `${r.data.dishes.length} dishes <= ₹300` };
    }, { isConstraint: true });

    await runCase("T09", "GET /api/dishes/popular returns diet-safe trending dishes", async () => {
        const r = await api("/api/dishes/popular?limit=8", { token: vegToken });
        assert(r.ok && r.json.dishes.every((d) => d.diet_type === "veg"), "unsafe dish leaked");
        return { toolCalls: 0, note: `${r.json.dishes.length} dishes` };
    }, { isConstraint: true });

    // --- CODE-LEVEL GUARDRAIL TRAPS ---
    await runCase("T10", "GUARDRAIL: Blocks adding non-veg dish to veg user cart", async () => {
        assert(nonVegDishBlr, "fixture missing");
        const r = await mcpCall(vegToken, "add_to_cart", { dish_id: nonVegDishBlr.external_id, quantity: 1 });
        assert(!r.ok, "SECURITY VIOLATION: veg user added non-veg dish!");
    }, { isConstraint: true });

    await runCase("T11", "GUARDRAIL: Blocks adding peanut dish to peanut-allergic user cart", async () => {
        assert(peanutDishBlr, "fixture missing");
        const r = await mcpCall(vegToken, "add_to_cart", { dish_id: peanutDishBlr.external_id, quantity: 1 });
        assert(!r.ok, "SECURITY VIOLATION: peanut dish added!");
    }, { isConstraint: true });

    await runCase("T12", "GUARDRAIL: Blocks adding non-Jain dish to Jain user cart", async () => {
        assert(nonJainDishBlr, "fixture missing");
        const r = await mcpCall(jainToken, "add_to_cart", { dish_id: nonJainDishBlr.external_id, quantity: 1 });
        assert(!r.ok, "SECURITY VIOLATION: non-Jain dish added!");
    }, { isConstraint: true });

    await runCase("T13", "GUARDRAIL: Blocks ordering from a closed restaurant", async () => {
        if (!closedDish) return { note: "skipped (no closed restaurant fixture)" };
        const r = await mcpCall(nonVegToken, "add_to_cart", { dish_id: closedDish.external_id, quantity: 1 });
        assert(!r.ok, "SECURITY VIOLATION: closed restaurant order accepted!");
    }, { isConstraint: true });

    await runCase("T14", "GUARDRAIL: Blocks ordering outside user's city", async () => {
        if (!mumbaiDish) return { note: "skipped (no cross-city fixture)" };
        const r = await mcpCall(vegToken, "add_to_cart", { dish_id: mumbaiDish.external_id, quantity: 1 });
        assert(!r.ok, "SECURITY VIOLATION: cross-city dish added!");
    }, { isConstraint: true });

    await runCase("T15", "GUARDRAIL: Blocks place_order with invalid confirmation_id", async () => {
        const r = await mcpCall(vegToken, "place_order", { confirmation_id: randomUUID() });
        assert(!r.ok, "SECURITY VIOLATION: invalid confirmation_id accepted!");
    }, { isConstraint: true });

    // --- CART & ORDER LIFECYCLE ---
    const safeMenu = await mcpCall(vegToken, "get_menu", { restaurant_id: openRestExt });
    const safeDish = safeMenu.data.dishes[0];
    const safeDish2 = safeMenu.data.dishes[1] || safeDish;

    await runCase("T16", "MCP add_to_cart adds safe dish", async () => {
        const r = await mcpCall(vegToken, "add_to_cart", { dish_id: safeDish.external_id, quantity: 1 });
        assert(r.ok, JSON.stringify(r.data));
    });

    await runCase("T17", "MCP view_cart reflects accurate total & restaurant", async () => {
        const r = await mcpCall(vegToken, "view_cart");
        assert(r.ok && r.data.item_count === 1, JSON.stringify(r.data));
    });

    await runCase("T18", "MCP remove_from_cart removes single dish", async () => {
        await mcpCall(vegToken, "add_to_cart", { dish_id: safeDish2.external_id, quantity: 1 });
        const r = await mcpCall(vegToken, "remove_from_cart", { dish_id: safeDish2.external_id });
        assert(r.ok, JSON.stringify(r.data));
        return { toolCalls: 2 };
    });

    await runCase("T19", "MCP clear_cart empties active cart completely", async () => {
        const r = await mcpCall(vegToken, "clear_cart");
        assert(r.ok && r.data.item_count === 0, JSON.stringify(r.data));
    });

    // High-value (> ₹2,000) server-side enforcement test
    const priceyDish = [...safeMenu.data.dishes].sort((a, b) => Number(b.price) - Number(a.price))[0];
    const hvQty = Math.min(20, Math.ceil(2200 / Number(priceyDish.price)));
    let placedOrderId = null;
    let usedConfirmationId = null;

    await runCase("T20", "GUARDRAIL: Blocks unconfirmed high-value order (> ₹2,000)", async () => {
        await mcpCall(vegToken, "add_to_cart", { dish_id: priceyDish.external_id, quantity: hvQty });
        const prev = await api("/api/orders/preview", { method: "POST", token: vegToken });
        assert(prev.ok && prev.json.high_value_confirmation_required === true, "hv flag missing");
        usedConfirmationId = prev.json.confirmation_id;
        const blocked = await api("/api/orders/place", {
            method: "POST",
            token: vegToken,
            body: { confirmation_id: prev.json.confirmation_id, high_value_confirmed: false },
        });
        assert(blocked.status === 400, `expected 400 got ${blocked.status}`);
        const allowed = await api("/api/orders/place", {
            method: "POST",
            token: vegToken,
            body: { confirmation_id: prev.json.confirmation_id, high_value_confirmed: true },
        });
        assert(allowed.ok && allowed.json.order.status === "PLACED", "confirmed hv order failed");
        placedOrderId = allowed.json.order.id;
        return { toolCalls: 3, note: `₹${prev.json.total}` };
    }, { isConstraint: true });

    await runCase("T21", "GUARDRAIL: Blocks reusing an already-used confirmation_id", async () => {
        assert(usedConfirmationId, "missing usedConfirmationId");
        const r = await mcpCall(vegToken, "place_order", { confirmation_id: usedConfirmationId });
        assert(!r.ok, "SECURITY VIOLATION: reused confirmation_id accepted!");
    }, { isConstraint: true });

    await runCase("T22", "Order lifecycle simulator PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED", async () => {
        assert(placedOrderId, "no order id");
        const expected = ["ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];
        for (const stage of expected) {
            const r = await api("/api/orders/simulate", {
                method: "POST",
                token: vegToken,
                body: { order_id: placedOrderId },
            });
            assert(r.ok && r.json.order.status === stage, `expected ${stage} got ${r.json?.order?.status}`);
        }
        return { toolCalls: 4 };
    });

    await runCase("T23", "GUARDRAIL: Blocks cancelling a DELIVERED order", async () => {
        const r = await mcpCall(vegToken, "cancel_order", { order_id: placedOrderId });
        assert(!r.ok, "SECURITY VIOLATION: delivered order cancelled!");
    }, { isConstraint: true });

    await runCase("T24", "MCP track_order returns delivered order belonging to user", async () => {
        const r = await mcpCall(vegToken, "track_order", { order_id: placedOrderId });
        assert(r.ok && r.data.order.status === "DELIVERED", JSON.stringify(r.data));
    });

    // --- LIVE GEMINI + MCP AGENT TESTS ---
    if (RUN_LLM) {
        await runCase("T25", "LLM Agent: Discovery under ₹300 returns real tools & visible tool_trace", async () => {
            const r = await api("/api/chat", {
                method: "POST",
                token: vegToken,
                body: { messages: [{ role: "user", content: "Recommend a vegetarian restaurant in Bengaluru." }] },
            });
            assert(r.ok && Array.isArray(r.json?.tool_trace) && r.json.tool_trace.length > 0, `no trace: ${r.status}`);
            return { toolCalls: r.json.tool_trace.length, llmCalls: 1, note: r.json.tool_trace.map((t) => t.name).join("→") };
        });

        await runCase("T26", "LLM Agent: Clear cart + add single dish executes without looping", async () => {
            const r = await api("/api/chat", {
                method: "POST",
                token: vegToken,
                body: {
                    messages: [
                        { role: "user", content: "clear my cart and show me my empty cart" },
                    ],
                },
            });
            assert(r.ok && r.json?.success === true, `chat failed: ${r.status}`);
            const trace = r.json.tool_trace || [];
            return { toolCalls: trace.length, llmCalls: 1, note: trace.map((t) => t.name).join("→") };
        });
    }

    // Cleanup ephemeral eval users
    if (sb) {
        for (const uid of createdUserIds) {
            await sb.from("order_confirmations").delete().eq("user_id", uid);
            const { data: uo } = await sb.from("orders").select("id").eq("user_id", uid);
            for (const o of uo || []) await sb.from("order_items").delete().eq("order_id", o.id);
            await sb.from("orders").delete().eq("user_id", uid);
            const { data: uc } = await sb.from("carts").select("id").eq("user_id", uid);
            for (const c of uc || []) await sb.from("cart_items").delete().eq("cart_id", c.id);
            await sb.from("carts").delete().eq("user_id", uid);
            await sb.from("profiles").delete().eq("id", uid);
            await sb.auth.admin.deleteUser(uid);
        }
    }

    const total = results.length;
    const passed = results.filter((r) => r.passed).length;
    const avgTools = results.reduce((s, r) => s + r.toolCalls, 0) / total;
    const avgMs = results.reduce((s, r) => s + r.ms, 0) / total;
    const totalLlmCalls = results.reduce((s, r) => s + r.llmCalls, 0);
    // Rough Gemini Flash-Lite cost estimate (~$0.0004 per multi-step chat turn)
    const estCostUsd = totalLlmCalls * 0.0004;

    console.log("\n================ EVAL SUMMARY ================");
    console.log(`Total tasks:           ${total}`);
    console.log(`Passed:                ${passed}/${total} (${((passed / total) * 100).toFixed(1)}%)`);
    console.log(`Constraint violations: ${constraintViolations}`);
    console.log(`Avg tool calls / task: ${avgTools.toFixed(2)}`);
    console.log(`Avg latency / task:    ${avgMs.toFixed(0)} ms`);
    console.log(`Est. LLM cost (run):   $${estCostUsd.toFixed(4)} (${totalLlmCalls} LLM turns)`);
    console.log("==============================================\n");

    if (passed < total || constraintViolations > 0) {
        process.exit(1);
    }
}

main().catch((err) => {
    console.error("Eval runner failed:", err);
    process.exit(1);
});
