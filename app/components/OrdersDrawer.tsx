"use client";

import { useEffect, useState } from "react";
import {
    AlertCircle,
    CheckCircle2,
    Clock,
    MapPin,
    Package,
    RefreshCw,
    RotateCcw,
    ShoppingBag,
    Store,
    X,
    XCircle,
} from "lucide-react";
import { createSupabaseBrowserClient } from "../../src/lib/supabase/client";
import type { OrderSummary } from "../lib/types";

interface OrdersDrawerProps {
    open: boolean;
    accessToken: string;
    userId?: string;
    initialOrderId?: string | null;
    refreshKey: number;
    onClose: () => void;
    onReorderCompleted: () => void;
    onToast: (type: "success" | "error" | "info", text: string) => void;
}

const TIMELINE_STAGES = [
    { key: "PLACED", label: "Order placed" },
    { key: "ACCEPTED", label: "Restaurant accepted" },
    { key: "PREPARING", label: "Food preparation" },
    { key: "OUT_FOR_DELIVERY", label: "Out for delivery" },
    { key: "DELIVERED", label: "Delivered" },
];

function getStageIndex(status: string): number {
    const normalized = status.toUpperCase();
    const index = TIMELINE_STAGES.findIndex((s) => s.key === normalized);
    return index === -1 ? 0 : index;
}

export default function OrdersDrawer({
    open,
    accessToken,
    userId,
    initialOrderId,
    refreshKey,
    onClose,
    onReorderCompleted,
    onToast,
}: OrdersDrawerProps) {
    const [orders, setOrders] = useState<OrderSummary[]>([]);
    const [selectedOrderId, setSelectedOrderId] = useState<string | null>(
        initialOrderId || null
    );
    const [trackedOrder, setTrackedOrder] = useState<OrderSummary | null>(null);
    const [loading, setLoading] = useState(false);
    const [trackingLoading, setTrackingLoading] = useState(false);
    const [cancellingId, setCancellingId] = useState<string | null>(null);
    const [reorderingId, setReorderingId] = useState<string | null>(null);
    const [simulatingId, setSimulatingId] = useState<string | null>(null);
    const [realtimeActive, setRealtimeActive] = useState(false);
    const [error, setError] = useState("");
    const [feedback, setFeedback] = useState("");

    async function fetchOrders() {
        if (!accessToken) return;
        setLoading(true);
        setError("");

        try {
            const response = await fetch("/api/orders", {
                headers: { Authorization: `Bearer ${accessToken}` },
            });
            const data = await response.json();

            if (!response.ok || data.success !== true) {
                throw new Error(data.message || "Unable to load your orders.");
            }

            const list: OrderSummary[] = Array.isArray(data.orders)
                ? data.orders
                : [];
            setOrders(list);

            if (initialOrderId) {
                setSelectedOrderId(initialOrderId);
            } else if (!selectedOrderId && list.length > 0) {
                setSelectedOrderId(list[0].id);
            }
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Unable to load orders."
            );
        } finally {
            setLoading(false);
        }
    }

    async function fetchOrderTracking(orderId: string) {
        if (!accessToken || !orderId) return;
        setTrackingLoading(true);
        setError("");

        try {
            const response = await fetch(
                `/api/orders/track?order_id=${encodeURIComponent(orderId)}`,
                {
                    headers: { Authorization: `Bearer ${accessToken}` },
                }
            );
            const data = await response.json();

            if (!response.ok || data.success !== true || !data.order) {
                throw new Error(data.message || "Unable to track order.");
            }

            const o = data.order;
            const listMatch = orders.find((item) => item.id === o.id);

            const refreshed: OrderSummary = {
                id: o.id,
                status: o.status,
                total: Number(o.total),
                restaurant: listMatch?.restaurant || "Restaurant",
                delivery_address: o.delivery_address,
                created_at: o.created_at,
                updated_at: o.updated_at,
                items: Array.isArray(o.items) ? o.items : [],
            };

            setTrackedOrder(refreshed);
            setOrders((prev) =>
                prev.map((item) => (item.id === refreshed.id ? refreshed : item))
            );
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Unable to track order."
            );
        } finally {
            setTrackingLoading(false);
        }
    }

    useEffect(() => {
        if (!open || !accessToken) return;
        let cancelled = false;

        async function loadInitialOrders() {
            setLoading(true);
            setError("");

            try {
                const response = await fetch("/api/orders", {
                    headers: { Authorization: `Bearer ${accessToken}` },
                });
                const data = await response.json();
                if (cancelled) return;

                if (!response.ok || data.success !== true) {
                    throw new Error(
                        data.message || "Unable to load your orders."
                    );
                }

                const list: OrderSummary[] = Array.isArray(data.orders)
                    ? data.orders
                    : [];
                setOrders(list);

                if (initialOrderId) {
                    setSelectedOrderId(initialOrderId);
                } else if (list.length > 0) {
                    setSelectedOrderId((prev) => prev || list[0].id);
                }
            } catch (err) {
                if (!cancelled) {
                    setError(
                        err instanceof Error
                            ? err.message
                            : "Unable to load orders."
                    );
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        loadInitialOrders();

        return () => {
            cancelled = true;
        };
    }, [open, accessToken, refreshKey, initialOrderId]);

    // Subscribe to Supabase Realtime updates on this user's orders (graceful fallback if unavailable)
    useEffect(() => {
        if (!open || !userId) return;

        let channel: ReturnType<
            ReturnType<typeof createSupabaseBrowserClient>["channel"]
        > | null = null;
        let supabase: ReturnType<typeof createSupabaseBrowserClient> | null = null;

        try {
            supabase = createSupabaseBrowserClient();
            channel = supabase
                .channel(`orders-user-${userId}`)
                .on(
                    "postgres_changes",
                    {
                        event: "UPDATE",
                        schema: "public",
                        table: "orders",
                        filter: `user_id=eq.${userId}`,
                    },
                    (payload) => {
                        const updated = payload.new as {
                            id?: string;
                            status?: string;
                            updated_at?: string;
                        };
                        if (!updated?.id || !updated?.status) return;
                        setOrders((prev) =>
                            prev.map((o) =>
                                o.id === updated.id
                                    ? {
                                          ...o,
                                          status: updated.status!,
                                          updated_at: updated.updated_at || o.updated_at,
                                      }
                                    : o
                            )
                        );
                        setTrackedOrder((prev) =>
                            prev && prev.id === updated.id
                                ? {
                                      ...prev,
                                      status: updated.status!,
                                      updated_at: updated.updated_at || prev.updated_at,
                                  }
                                : prev
                        );
                    }
                )
                .subscribe((status) => {
                    setRealtimeActive(status === "SUBSCRIBED");
                });
        } catch {
            // Gracefully rely on manual Sync button if Realtime isn't configured.
        }

        return () => {
            setRealtimeActive(false);
            if (supabase && channel) {
                void supabase.removeChannel(channel);
            }
        };
    }, [open, userId]);

    async function handleCancelOrder(orderId: string) {
        if (!accessToken || cancellingId) return;
        setCancellingId(orderId);
        setError("");
        setFeedback("");

        try {
            const response = await fetch("/api/orders/cancel", {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ order_id: orderId }),
            });
            const data = await response.json();

            if (!response.ok || data.success !== true) {
                throw new Error(data.message || "Unable to cancel order.");
            }

            setFeedback("Order cancelled successfully.");
            onToast("info", "Order cancelled successfully.");
            setOrders((prev) =>
                prev.map((item) =>
                    item.id === orderId
                        ? {
                              ...item,
                              status: "CANCELLED",
                              updated_at:
                                  data.order?.updated_at || new Date().toISOString(),
                          }
                        : item
                )
            );
            setTrackedOrder((prev) =>
                prev && prev.id === orderId
                    ? {
                          ...prev,
                          status: "CANCELLED",
                          updated_at:
                              data.order?.updated_at || new Date().toISOString(),
                      }
                    : prev
            );
        } catch (err) {
            const msg =
                err instanceof Error ? err.message : "Unable to cancel order.";
            setError(msg);
            onToast("error", msg);
        } finally {
            setCancellingId(null);
        }
    }

    async function handleSimulateAdvance(orderId: string) {
        if (!accessToken || simulatingId) return;
        setSimulatingId(orderId);
        setError("");
        setFeedback("");

        try {
            const response = await fetch("/api/orders/simulate", {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ order_id: orderId }),
            });
            const data = await response.json();

            if (!response.ok || data.success !== true) {
                throw new Error(data.message || "Unable to advance order.");
            }

            if (data.order?.status) {
                setOrders((prev) =>
                    prev.map((item) =>
                        item.id === orderId
                            ? {
                                  ...item,
                                  status: data.order.status,
                                  updated_at:
                                      data.order.updated_at ||
                                      new Date().toISOString(),
                              }
                            : item
                    )
                );
                setTrackedOrder((prev) =>
                    prev && prev.id === orderId
                        ? {
                              ...prev,
                              status: data.order.status,
                              updated_at:
                                  data.order.updated_at ||
                                  new Date().toISOString(),
                          }
                        : prev
                );
            }

            setFeedback(data.message || "Order status updated.");
            onToast("info", data.message || "Order status updated.");
        } catch (err) {
            const msg =
                err instanceof Error ? err.message : "Unable to advance order.";
            setError(msg);
            onToast("error", msg);
        } finally {
            setSimulatingId(null);
        }
    }

    async function handleReorder(order: OrderSummary) {
        if (!accessToken || reorderingId || order.items.length === 0) return;
        setReorderingId(order.id);
        setError("");
        setFeedback("");

        try {
            await fetch("/api/cart?clear=true", {
                method: "DELETE",
                headers: { Authorization: `Bearer ${accessToken}` },
            });

            let addedCount = 0;
            for (const item of order.items) {
                const res = await fetch("/api/cart", {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${accessToken}`,
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        dish_id: item.dish_id,
                        quantity: Math.min(20, Math.max(1, item.quantity)),
                    }),
                });
                const data = await res.json();
                if (res.ok && data.success) {
                    addedCount++;
                }
            }

            if (addedCount === 0) {
                throw new Error(
                    "None of the dishes from this order are currently available."
                );
            }

            onToast(
                "success",
                `Added ${addedCount} dish${addedCount === 1 ? "" : "es"} back to your cart!`
            );
            onReorderCompleted();
        } catch (err) {
            const msg =
                err instanceof Error ? err.message : "Unable to reorder.";
            setError(msg);
            onToast("error", msg);
        } finally {
            setReorderingId(null);
        }
    }

    if (!open) return null;

    const activeOrderId =
        selectedOrderId || initialOrderId || orders[0]?.id || null;
    const activeOrder =
        (activeOrderId &&
            (trackedOrder?.id === activeOrderId
                ? trackedOrder
                : orders.find((o) => o.id === activeOrderId))) ||
        orders[0] ||
        null;

    const isCancelled = activeOrder?.status.toUpperCase() === "CANCELLED";
    const stageIdx = activeOrder ? getStageIndex(activeOrder.status) : 0;

    return (
        <div
            className="tg-drawer-overlay"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-label="My orders and tracking"
        >
            <aside
                className="tg-drawer orders-drawer"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="tg-drawer-header">
                    <div>
                        <span className="section-kicker">
                            ORDER HISTORY {realtimeActive ? "· LIVE" : ""}
                        </span>
                        <h2>My Orders</h2>
                        <p>
                            {realtimeActive
                                ? "Realtime Supabase updates active"
                                : "Live status directly from Twiggy Genie backend"}
                        </p>
                    </div>
                    <div className="drawer-header-actions">
                        <button
                            type="button"
                            className="icon-circle-btn"
                            disabled={loading}
                            onClick={fetchOrders}
                            aria-label="Refresh orders"
                        >
                            <RefreshCw size={17} className={loading ? "spin" : ""} />
                        </button>
                        <button
                            type="button"
                            className="icon-circle-btn"
                            onClick={onClose}
                            aria-label="Close orders"
                        >
                            <X size={20} />
                        </button>
                    </div>
                </div>

                {error && (
                    <div className="tg-inline-alert error">
                        <AlertCircle size={16} />
                        <span>{error}</span>
                    </div>
                )}

                {feedback && (
                    <div className="tg-inline-alert success">
                        <CheckCircle2 size={16} />
                        <span>{feedback}</span>
                    </div>
                )}

                {loading && orders.length === 0 ? (
                    <div className="tg-drawer-empty">
                        <div className="restaurant-loader" />
                        <p>Loading your orders...</p>
                    </div>
                ) : orders.length === 0 ? (
                    <div className="tg-drawer-empty">
                        <div className="empty-circle-badge">
                            <Package size={30} />
                        </div>
                        <h3>No orders yet</h3>
                        <p>
                            Once you place an order, you can track its real-time status,
                            reorder favourites, or cancel while PLACED.
                        </p>
                        <button
                            type="button"
                            className="primary-button"
                            onClick={onClose}
                        >
                            Explore restaurants
                        </button>
                    </div>
                ) : (
                    <div className="orders-scroll-body">
                        <div className="orders-list">
                            {orders.map((order) => {
                                const selected = activeOrder?.id === order.id;
                                const statusClass = order.status.toLowerCase();
                                return (
                                    <button
                                        key={order.id}
                                        type="button"
                                        className={`order-summary-card ${selected ? "selected" : ""}`}
                                        onClick={() => {
                                            setFeedback("");
                                            setSelectedOrderId(order.id);
                                            fetchOrderTracking(order.id);
                                        }}
                                    >
                                        <div className="order-card-top">
                                            <strong>
                                                <Store size={14} />{" "}
                                                {order.restaurant || "Restaurant"}
                                            </strong>
                                            <span className={`status-pill ${statusClass}`}>
                                                {order.status}
                                            </span>
                                        </div>
                                        <div className="order-card-meta">
                                            <span>
                                                #{order.id.slice(0, 8)} ·{" "}
                                                {order.items.reduce(
                                                    (sum, it) => sum + it.quantity,
                                                    0
                                                )}{" "}
                                                items
                                            </span>
                                            <strong>₹{order.total.toFixed(2)}</strong>
                                        </div>
                                        <small className="order-card-date">
                                            {new Date(order.created_at).toLocaleString(
                                                "en-IN",
                                                {
                                                    dateStyle: "medium",
                                                    timeStyle: "short",
                                                }
                                            )}
                                        </small>
                                    </button>
                                );
                            })}
                        </div>

                        {activeOrder && (
                            <div className="order-detail-panel">
                                <div className="order-detail-header">
                                    <div>
                                        <span className="section-kicker">
                                            ORDER TRACKING
                                        </span>
                                        <h3>{activeOrder.restaurant || "Your Order"}</h3>
                                        <small className="mono-id">
                                            ID: {activeOrder.id}
                                        </small>
                                    </div>
                                    <button
                                        type="button"
                                        className="mini-refresh-btn"
                                        disabled={trackingLoading}
                                        onClick={() =>
                                            fetchOrderTracking(activeOrder.id)
                                        }
                                    >
                                        <RefreshCw
                                            size={13}
                                            className={trackingLoading ? "spin" : ""}
                                        />
                                        Sync
                                    </button>
                                </div>

                                <div className="order-backend-badge">
                                    <span className={`status-pill ${activeOrder.status.toLowerCase()}`}>
                                        Backend status: {activeOrder.status}
                                    </span>
                                    <small>
                                        <Clock size={12} /> Updated{" "}
                                        {new Date(
                                            activeOrder.updated_at ||
                                                activeOrder.created_at
                                        ).toLocaleTimeString("en-IN", {
                                            timeStyle: "short",
                                        })}
                                    </small>
                                </div>

                                {isCancelled ? (
                                    <div className="cancelled-banner">
                                        <XCircle size={22} />
                                        <div>
                                            <strong>Order cancelled</strong>
                                            <p>
                                                This order was cancelled and will not be
                                                prepared.
                                            </p>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="tracking-timeline">
                                        {TIMELINE_STAGES.map((stage, idx) => {
                                            const completed = idx <= stageIdx;
                                            const isCurrent = idx === stageIdx;
                                            return (
                                                <div
                                                    key={stage.key}
                                                    className={`timeline-step ${
                                                        completed ? "completed" : ""
                                                    } ${isCurrent ? "current" : ""}`}
                                                >
                                                    <div className="timeline-dot" />
                                                    <div className="timeline-copy">
                                                        <strong>{stage.label}</strong>
                                                        <span>
                                                            {isCurrent
                                                                ? "Confirmed by backend"
                                                                : completed
                                                                  ? "Completed"
                                                                  : "Upcoming stage (illustrative)"}
                                                        </span>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}

                                <div className="order-address-row">
                                    <MapPin size={15} />
                                    <span>{activeOrder.delivery_address}</span>
                                </div>

                                <div className="order-items-box">
                                    <h4>
                                        <ShoppingBag size={14} /> Ordered items
                                    </h4>
                                    {activeOrder.items.map((item, idx) => (
                                        <div
                                            className="checkout-item-row"
                                            key={`${item.dish_id}-${idx}`}
                                        >
                                            <span>
                                                <strong>{item.quantity}×</strong>{" "}
                                                {item.dish_name}
                                            </span>
                                            <span>
                                                ₹
                                                {(
                                                    Number(item.unit_price) *
                                                    item.quantity
                                                ).toFixed(2)}
                                            </span>
                                        </div>
                                    ))}
                                    <div className="checkout-divider" />
                                    <div className="summary-row summary-total">
                                        <span>Total</span>
                                        <strong>
                                            ₹{activeOrder.total.toFixed(2)}
                                        </strong>
                                    </div>
                                </div>

                                <div className="order-action-buttons">
                                    {!isCancelled &&
                                        activeOrder.status.toUpperCase() !==
                                            "DELIVERED" && (
                                            <button
                                                type="button"
                                                className="outline-button full-width-btn sim-advance-btn"
                                                disabled={
                                                    simulatingId === activeOrder.id
                                                }
                                                onClick={() =>
                                                    handleSimulateAdvance(
                                                        activeOrder.id
                                                    )
                                                }
                                            >
                                                <Clock size={15} />
                                                {simulatingId === activeOrder.id
                                                    ? "Updating status..."
                                                    : "Advance Status (Simulator)"}
                                            </button>
                                        )}

                                    <button
                                        type="button"
                                        className="primary-button full-width-btn"
                                        disabled={reorderingId === activeOrder.id}
                                        onClick={() => handleReorder(activeOrder)}
                                    >
                                        <RotateCcw size={15} />
                                        {reorderingId === activeOrder.id
                                            ? "Adding to cart..."
                                            : "Reorder Items"}
                                    </button>

                                    {activeOrder.status.toUpperCase() === "PLACED" && (
                                        <button
                                            type="button"
                                            className="cancel-order-btn"
                                            disabled={cancellingId === activeOrder.id}
                                            onClick={() =>
                                                handleCancelOrder(activeOrder.id)
                                            }
                                        >
                                            <XCircle size={16} />
                                            {cancellingId === activeOrder.id
                                                ? "Cancelling..."
                                                : "Cancel Order"}
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </aside>
        </div>
    );
}
