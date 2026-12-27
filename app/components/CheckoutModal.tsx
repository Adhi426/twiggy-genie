"use client";

import { useEffect, useState } from "react";
import {
    AlertCircle,
    AlertTriangle,
    ArrowRight,
    CheckCircle2,
    Clock,
    MapPin,
    Receipt,
    ShieldCheck,
    Store,
    X,
} from "lucide-react";
import type { OrderPreview, OrderSummary } from "../lib/types";

interface CheckoutModalProps {
    open: boolean;
    accessToken: string;
    onClose: () => void;
    onOrderPlaced: (order: OrderSummary) => void;
    onTrackOrder: (orderId: string) => void;
}

export default function CheckoutModal({
    open,
    accessToken,
    onClose,
    onOrderPlaced,
    onTrackOrder,
}: CheckoutModalProps) {
    const [loadingPreview, setLoadingPreview] = useState(false);
    const [preview, setPreview] = useState<OrderPreview | null>(null);
    const [previewError, setPreviewError] = useState("");

    const [confirmed, setConfirmed] = useState(false);
    const [highValueConfirmed, setHighValueConfirmed] = useState(false);
    const [placing, setPlacing] = useState(false);
    const [placeError, setPlaceError] = useState("");

    const [placedOrder, setPlacedOrder] = useState<OrderSummary | null>(null);
    const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

    async function loadPreview() {
        setLoadingPreview(true);
        setPreviewError("");
        setPlaceError("");
        setConfirmed(false);
        setHighValueConfirmed(false);
        setPlacedOrder(null);
        setPreview(null);

        try {
            const response = await fetch("/api/orders/preview", {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    "Content-Type": "application/json",
                },
            });

            const data = await response.json();

            if (!response.ok || data.success !== true) {
                throw new Error(data.message || "Unable to preview your order.");
            }

            setPreview({
                confirmation_id: data.confirmation_id,
                expires_at: data.expires_at,
                restaurant: data.restaurant,
                delivery_address: data.delivery_address,
                items: data.items || [],
                subtotal: Number(data.subtotal) || 0,
                delivery_fee: Number(data.delivery_fee) || 0,
                total: Number(data.total) || 0,
                estimated_delivery_minutes: Number(data.estimated_delivery_minutes) || 30,
                requires_confirmation: Boolean(data.requires_confirmation),
                high_value_confirmation_required: Boolean(
                    data.high_value_confirmation_required
                ),
            });
        } catch (err) {
            setPreviewError(
                err instanceof Error ? err.message : "Unable to preview order."
            );
        } finally {
            setLoadingPreview(false);
        }
    }

    useEffect(() => {
        if (!open || !accessToken) return;
        let cancelled = false;

        async function init() {
            setLoadingPreview(true);
            setPreviewError("");
            setPlaceError("");
            setConfirmed(false);
            setHighValueConfirmed(false);
            setPlacedOrder(null);
            setPreview(null);

            try {
                const response = await fetch("/api/orders/preview", {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${accessToken}`,
                        "Content-Type": "application/json",
                    },
                });
                const data = await response.json();
                if (cancelled) return;

                if (!response.ok || data.success !== true) {
                    throw new Error(data.message || "Unable to preview your order.");
                }

                setPreview({
                    confirmation_id: data.confirmation_id,
                    expires_at: data.expires_at,
                    restaurant: data.restaurant,
                    delivery_address: data.delivery_address,
                    items: data.items || [],
                    subtotal: Number(data.subtotal) || 0,
                    delivery_fee: Number(data.delivery_fee) || 0,
                    total: Number(data.total) || 0,
                    estimated_delivery_minutes:
                        Number(data.estimated_delivery_minutes) || 30,
                    requires_confirmation: Boolean(data.requires_confirmation),
                    high_value_confirmation_required: Boolean(
                        data.high_value_confirmation_required
                    ),
                });
            } catch (err) {
                if (!cancelled) {
                    setPreviewError(
                        err instanceof Error ? err.message : "Unable to preview order."
                    );
                }
            } finally {
                if (!cancelled) {
                    setLoadingPreview(false);
                }
            }
        }

        init();

        return () => {
            cancelled = true;
        };
    }, [open, accessToken]);

    useEffect(() => {
        if (!preview || placedOrder) {
            return;
        }

        const updateTimer = () => {
            const diff = Math.max(
                0,
                Math.floor((new Date(preview.expires_at).getTime() - Date.now()) / 1000)
            );
            setSecondsLeft(diff);
        };

        updateTimer();
        const id = window.setInterval(updateTimer, 1000);
        return () => window.clearInterval(id);
    }, [preview, placedOrder]);

    if (!open) return null;

    const isExpired = secondsLeft !== null && secondsLeft <= 0;
    const canSubmit =
        Boolean(preview) &&
        !isExpired &&
        !placing &&
        confirmed &&
        (!preview?.high_value_confirmation_required || highValueConfirmed);

    async function handlePlaceOrder() {
        if (!preview || !canSubmit) return;

        setPlacing(true);
        setPlaceError("");

        try {
            const response = await fetch("/api/orders/place", {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    confirmation_id: preview.confirmation_id,
                    high_value_confirmed:
                        !preview.high_value_confirmation_required ||
                        highValueConfirmed,
                }),
            });

            const data = await response.json();

            if (!response.ok || data.success !== true || !data.order) {
                throw new Error(data.message || "Unable to place your order.");
            }

            const order: OrderSummary = {
                id: data.order.id,
                status: data.order.status,
                total: Number(data.order.total),
                restaurant: data.order.restaurant,
                delivery_address: data.order.delivery_address,
                estimated_delivery_minutes: data.order.estimated_delivery_minutes,
                created_at: data.order.created_at,
                items: (data.order.items || []).map(
                    (it: {
                        dish_id: string;
                        name?: string;
                        dish_name?: string;
                        unit_price: number;
                        quantity: number;
                    }) => ({
                        dish_id: it.dish_id,
                        dish_name: it.name || it.dish_name || "Dish",
                        unit_price: Number(it.unit_price),
                        quantity: it.quantity,
                    })
                ),
            };

            setPlacedOrder(order);
            onOrderPlaced(order);
        } catch (err) {
            setPlaceError(
                err instanceof Error ? err.message : "Order submission failed."
            );
        } finally {
            setPlacing(false);
        }
    }

    const minutes = secondsLeft !== null ? Math.floor(secondsLeft / 60) : 0;
    const secs = secondsLeft !== null ? secondsLeft % 60 : 0;

    return (
        <div
            className="tg-modal-overlay"
            onClick={placing ? undefined : onClose}
            role="dialog"
            aria-modal="true"
            aria-label="Checkout"
        >
            <div
                className="tg-modal checkout-modal"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="tg-modal-header">
                    <div>
                        <span className="section-kicker">
                            {placedOrder ? "ORDER CONFIRMED" : "REVIEW & CONFIRM"}
                        </span>
                        <h2>{placedOrder ? "Order Placed!" : "Checkout"}</h2>
                    </div>

                    <button
                        type="button"
                        className="icon-circle-btn"
                        disabled={placing}
                        onClick={onClose}
                        aria-label="Close checkout"
                    >
                        <X size={20} />
                    </button>
                </div>

                {placedOrder ? (
                    <div className="order-success-view">
                        <div className="success-burst">
                            <CheckCircle2 size={46} />
                        </div>
                        <h3>Deliciousness is on the way!</h3>
                        <p className="success-subtitle">
                            Your order from <strong>{placedOrder.restaurant}</strong> has
                            been received and saved.
                        </p>

                        <div className="success-details-card">
                            <div>
                                <span>Order ID</span>
                                <strong className="mono-id">
                                    {placedOrder.id.slice(0, 8)}…
                                </strong>
                            </div>
                            <div>
                                <span>Status</span>
                                <strong className="status-pill placed">
                                    {placedOrder.status}
                                </strong>
                            </div>
                            <div>
                                <span>Total paid</span>
                                <strong>₹{placedOrder.total.toFixed(2)}</strong>
                            </div>
                            <div>
                                <span>Est. delivery</span>
                                <strong>
                                    ~{placedOrder.estimated_delivery_minutes || 30} min
                                </strong>
                            </div>
                        </div>

                        <div className="success-actions">
                            <button
                                type="button"
                                className="primary-button full-width-btn"
                                onClick={() => onTrackOrder(placedOrder.id)}
                            >
                                Track Order <ArrowRight size={17} />
                            </button>
                            <button
                                type="button"
                                className="outline-button full-width-btn"
                                onClick={onClose}
                            >
                                Back to exploring
                            </button>
                        </div>
                    </div>
                ) : loadingPreview ? (
                    <div className="tg-modal-state">
                        <div className="restaurant-loader" />
                        <h3>Generating live order preview...</h3>
                        <p>Verifying restaurant availability, items and delivery ETA.</p>
                    </div>
                ) : previewError ? (
                    <div className="tg-modal-state">
                        <AlertCircle size={40} className="empty-icon-coral" />
                        <h3>Couldn&apos;t prepare checkout</h3>
                        <p>{previewError}</p>
                        <div className="state-button-row">
                            <button
                                type="button"
                                className="primary-button"
                                onClick={loadPreview}
                            >
                                Retry Preview
                            </button>
                            <button
                                type="button"
                                className="outline-button"
                                onClick={onClose}
                            >
                                Close
                            </button>
                        </div>
                    </div>
                ) : preview ? (
                    <div className="checkout-body">
                        <div className="checkout-meta-grid">
                            <div className="checkout-meta-card">
                                <Store size={17} />
                                <div>
                                    <small>Restaurant</small>
                                    <strong>{preview.restaurant}</strong>
                                </div>
                            </div>

                            <div className="checkout-meta-card">
                                <MapPin size={17} />
                                <div>
                                    <small>Delivering to</small>
                                    <strong>{preview.delivery_address}</strong>
                                </div>
                            </div>

                            <div className="checkout-meta-card">
                                <Clock size={17} />
                                <div>
                                    <small>Estimated arrival</small>
                                    <strong>
                                        {preview.estimated_delivery_minutes} mins
                                    </strong>
                                </div>
                            </div>
                        </div>

                        <div className="checkout-items-box">
                            <div className="checkout-box-title">
                                <Receipt size={15} />
                                <span>Order Summary</span>
                                {secondsLeft !== null && (
                                    <span
                                        className={`quote-timer ${isExpired ? "expired" : ""}`}
                                    >
                                        {isExpired
                                            ? "Preview expired"
                                            : `Valid ${minutes}:${String(secs).padStart(2, "0")}`}
                                    </span>
                                )}
                            </div>

                            {preview.items.map((item) => (
                                <div className="checkout-item-row" key={item.dish_id}>
                                    <span>
                                        <strong>{item.quantity}×</strong> {item.name}
                                    </span>
                                    <strong>₹{Number(item.subtotal).toFixed(2)}</strong>
                                </div>
                            ))}

                            <div className="checkout-divider" />

                            <div className="summary-row">
                                <span>Subtotal</span>
                                <span>₹{preview.subtotal.toFixed(2)}</span>
                            </div>
                            <div className="summary-row">
                                <span>Delivery fee</span>
                                <span>₹{preview.delivery_fee.toFixed(2)}</span>
                            </div>
                            <div className="summary-row summary-total">
                                <span>Total amount</span>
                                <strong>₹{preview.total.toFixed(2)}</strong>
                            </div>
                        </div>

                        {preview.high_value_confirmation_required && (
                            <label className="high-value-box">
                                <input
                                    type="checkbox"
                                    checked={highValueConfirmed}
                                    onChange={(e) =>
                                        setHighValueConfirmed(e.target.checked)
                                    }
                                />
                                <div>
                                    <strong>
                                        <AlertTriangle size={14} /> High-value order
                                        confirmation
                                    </strong>
                                    <span>
                                        This order exceeds ₹2,000. I explicitly confirm
                                        the total of ₹{preview.total.toFixed(2)}.
                                    </span>
                                </div>
                            </label>
                        )}

                        <label className="confirm-checkbox">
                            <input
                                type="checkbox"
                                checked={confirmed}
                                onChange={(e) => setConfirmed(e.target.checked)}
                            />
                            <span>
                                <ShieldCheck size={14} /> I have reviewed the items,
                                delivery address and total amount and want to place this
                                order.
                            </span>
                        </label>

                        {isExpired && (
                            <div className="tg-inline-alert warning">
                                <AlertCircle size={16} />
                                <span>
                                    This confirmation quote has expired. Refresh to get a
                                    new preview before placing your order.
                                </span>
                                <button
                                    type="button"
                                    className="inline-retry-btn"
                                    onClick={loadPreview}
                                >
                                    Refresh
                                </button>
                            </div>
                        )}

                        {placeError && (
                            <div className="tg-inline-alert error">
                                <AlertCircle size={16} />
                                <span>{placeError}</span>
                            </div>
                        )}

                        <div className="checkout-actions">
                            <button
                                type="button"
                                className="outline-button"
                                disabled={placing}
                                onClick={onClose}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                className="primary-button checkout-submit-btn"
                                disabled={!canSubmit}
                                onClick={handlePlaceOrder}
                            >
                                {placing
                                    ? "Placing Order..."
                                    : `Confirm & Place Order · ₹${preview.total.toFixed(2)}`}
                            </button>
                        </div>
                    </div>
                ) : null}
            </div>
        </div>
    );
}
