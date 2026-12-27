"use client";

import Image from "next/image";
import { useState } from "react";
import {
    AlertCircle,
    ArrowRight,
    Minus,
    Plus,
    ShoppingBag,
    Store,
    Trash2,
    X,
} from "lucide-react";
import type { CartData } from "../lib/types";
import { getDishImage } from "../lib/foodImages";

interface CartDrawerProps {
    open: boolean;
    cart: CartData;
    loading: boolean;
    error: string;
    onClose: () => void;
    onRetry: () => void;
    onUpdateQuantity: (dishId: string, quantity: number) => Promise<void>;
    onRemoveItem: (dishId: string) => Promise<void>;
    onClearCart: () => Promise<void>;
    onProceedToCheckout: () => void;
}

const DELIVERY_FEE_ESTIMATE = 30;

export default function CartDrawer({
    open,
    cart,
    loading,
    error,
    onClose,
    onRetry,
    onUpdateQuantity,
    onRemoveItem,
    onClearCart,
    onProceedToCheckout,
}: CartDrawerProps) {
    const [busyItem, setBusyItem] = useState<string | null>(null);
    const [clearing, setClearing] = useState(false);
    const [localError, setLocalError] = useState("");

    if (!open) return null;

    async function runItemAction(dishId: string, fn: () => Promise<void>) {
        setBusyItem(dishId);
        setLocalError("");
        try {
            await fn();
        } catch (err) {
            setLocalError(
                err instanceof Error ? err.message : "Unable to update cart."
            );
        } finally {
            setBusyItem(null);
        }
    }

    async function handleClear() {
        setClearing(true);
        setLocalError("");
        try {
            await onClearCart();
        } catch (err) {
            setLocalError(
                err instanceof Error ? err.message : "Unable to clear cart."
            );
        } finally {
            setClearing(false);
        }
    }

    const displayError = localError || error;
    const grandEstimate = cart.total > 0 ? cart.total + DELIVERY_FEE_ESTIMATE : 0;

    return (
        <div
            className="tg-drawer-overlay"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-label="Shopping cart"
        >
            <aside
                className="tg-drawer"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="tg-drawer-header">
                    <div>
                        <span className="section-kicker">YOUR BAG</span>
                        <h2>My Cart</h2>
                        <p>
                            {cart.item_count}{" "}
                            {cart.item_count === 1 ? "item" : "items"} ready to order
                        </p>
                    </div>

                    <button
                        type="button"
                        className="icon-circle-btn"
                        onClick={onClose}
                        aria-label="Close cart"
                    >
                        <X size={20} />
                    </button>
                </div>

                {cart.restaurant && cart.items.length > 0 && (
                    <div className="cart-restaurant-banner">
                        <Store size={16} />
                        <div>
                            <strong>{cart.restaurant.name}</strong>
                            <small>{cart.restaurant.city}</small>
                        </div>
                        <button
                            type="button"
                            className="cart-clear-link"
                            disabled={clearing || loading}
                            onClick={handleClear}
                        >
                            {clearing ? "Clearing..." : "Clear"}
                        </button>
                    </div>
                )}

                {cart.multiple_restaurants && (
                    <div className="tg-inline-alert warning">
                        <AlertCircle size={16} />
                        <span>
                            Your cart has dishes from multiple restaurants. Remove extras
                            so you can order from one restaurant at a time.
                        </span>
                    </div>
                )}

                {displayError && (
                    <div className="tg-inline-alert error">
                        <AlertCircle size={16} />
                        <span>{displayError}</span>
                    </div>
                )}

                {loading && cart.items.length === 0 ? (
                    <div className="tg-drawer-empty">
                        <div className="restaurant-loader" />
                        <p>Loading your cart...</p>
                    </div>
                ) : error && cart.items.length === 0 ? (
                    <div className="tg-drawer-empty">
                        <AlertCircle size={36} className="empty-icon-coral" />
                        <h3>Couldn&apos;t load your cart</h3>
                        <p>{error}</p>
                        <button type="button" className="primary-button" onClick={onRetry}>
                            Try again
                        </button>
                    </div>
                ) : cart.items.length === 0 ? (
                    <div className="tg-drawer-empty">
                        <div className="empty-circle-badge">
                            <ShoppingBag size={30} />
                        </div>
                        <h3>Your cart is empty</h3>
                        <p>
                            Explore restaurants or ask Twiggy Genie to add your
                            favourite dishes.
                        </p>
                        <button
                            type="button"
                            className="primary-button"
                            onClick={() => {
                                onClose();
                                document
                                    .getElementById("restaurants")
                                    ?.scrollIntoView({ behavior: "smooth" });
                            }}
                        >
                            Browse restaurants <ArrowRight size={16} />
                        </button>
                    </div>
                ) : (
                    <>
                        <div className="cart-items-list">
                            {cart.items.map((item) => {
                                const isBusy = busyItem === item.dish_id;
                                return (
                                    <div className="cart-item-card" key={item.dish_id}>
                                        <Image
                                            src={getDishImage(item.name)}
                                            alt={item.name}
                                            width={68}
                                            height={68}
                                            className="cart-item-thumb"
                                        />

                                        <div className="cart-item-body">
                                            <div className="cart-item-top">
                                                <h3>{item.name}</h3>
                                                <button
                                                    type="button"
                                                    className="cart-remove-btn"
                                                    disabled={isBusy}
                                                    onClick={() =>
                                                        runItemAction(item.dish_id, () =>
                                                            onRemoveItem(item.dish_id)
                                                        )
                                                    }
                                                    aria-label={`Remove ${item.name}`}
                                                >
                                                    <Trash2 size={15} />
                                                </button>
                                            </div>

                                            <p className="cart-item-unit">
                                                ₹{Number(item.price).toFixed(0)} each
                                            </p>

                                            <div className="cart-item-controls">
                                                <div className="quantity-control">
                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={() =>
                                                            runItemAction(item.dish_id, () =>
                                                                onUpdateQuantity(
                                                                    item.dish_id,
                                                                    item.quantity - 1
                                                                )
                                                            )
                                                        }
                                                        aria-label={`Decrease quantity of ${item.name}`}
                                                    >
                                                        <Minus size={13} />
                                                    </button>
                                                    <span>{isBusy ? "…" : item.quantity}</span>
                                                    <button
                                                        type="button"
                                                        disabled={isBusy || item.quantity >= 20}
                                                        onClick={() =>
                                                            runItemAction(item.dish_id, () =>
                                                                onUpdateQuantity(
                                                                    item.dish_id,
                                                                    item.quantity + 1
                                                                )
                                                            )
                                                        }
                                                        aria-label={`Increase quantity of ${item.name}`}
                                                    >
                                                        <Plus size={13} />
                                                    </button>
                                                </div>

                                                <strong className="cart-item-subtotal">
                                                    ₹{Number(item.subtotal).toFixed(2)}
                                                </strong>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="cart-footer-summary">
                            <div className="summary-row">
                                <span>Subtotal</span>
                                <strong>₹{cart.total.toFixed(2)}</strong>
                            </div>
                            <div className="summary-row">
                                <span>Delivery fee</span>
                                <strong>₹{DELIVERY_FEE_ESTIMATE.toFixed(2)}</strong>
                            </div>
                            <div className="summary-row summary-total">
                                <span>Estimated total</span>
                                <strong>₹{grandEstimate.toFixed(2)}</strong>
                            </div>

                            <button
                                type="button"
                                className="primary-button full-width-btn"
                                disabled={loading || cart.multiple_restaurants}
                                onClick={onProceedToCheckout}
                            >
                                Proceed to Checkout <ArrowRight size={18} />
                            </button>
                            <small className="cart-footer-note">
                                Exact totals & ETA are confirmed before placing your order.
                            </small>
                        </div>
                    </>
                )}
            </aside>
        </div>
    );
}
