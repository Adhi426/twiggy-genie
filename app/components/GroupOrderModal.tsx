"use client";

import { useEffect, useMemo, useState } from "react";
import {
    AlertCircle,
    ArrowLeftRight,
    Check,
    Copy,
    ExternalLink,
    RefreshCw,
    Search,
    ShoppingBag,
    Star,
    Store,
    Users,
    X,
} from "lucide-react";
import { formatPriceBand } from "../lib/types";

interface RestaurantOption {
    external_id: string;
    name: string;
    cuisine: string[];
    city: string;
    rating: number;
    is_open: boolean;
    price_band: number;
}

interface GroupItem {
    id: string;
    member_name: string;
    dish_id: string;
    dish_name: string;
    unit_price: number;
    quantity: number;
    diet_type: string;
}

interface GroupOrderState {
    code: string;
    host_name: string;
    city: string;
    restaurant_external_id: string;
    restaurant_name: string;
    expires_at: string;
    items: GroupItem[];
    item_count?: number;
    total: number;
}

interface GroupOrderModalProps {
    open: boolean;
    accessToken: string;
    hostName: string;
    city?: string;
    restaurantExternalId?: string;
    onClose: () => void;
    onImportedToCart: () => void;
    onToast: (type: "success" | "error" | "info", text: string) => void;
}

export default function GroupOrderModal({
    open,
    accessToken,
    hostName,
    city,
    restaurantExternalId,
    onClose,
    onImportedToCart,
    onToast,
}: GroupOrderModalProps) {
    const [group, setGroup] = useState<GroupOrderState | null>(null);
    const [shareUrl, setShareUrl] = useState("");
    const [restaurants, setRestaurants] = useState<RestaurantOption[]>([]);
    const [loadingRestaurants, setLoadingRestaurants] = useState(false);
    const [restaurantSearch, setRestaurantSearch] = useState("");
    const [selectedRestId, setSelectedRestId] = useState("");
    const [creating, setCreating] = useState(false);
    const [importing, setImporting] = useState(false);
    const [copied, setCopied] = useState(false);
    const [error, setError] = useState("");

    async function refreshGroup(code: string) {
        try {
            const res = await fetch(`/api/group-order/${encodeURIComponent(code)}`);
            const data = await res.json();
            if (res.ok && data.success && data.group_order) {
                setGroup(data.group_order);
            }
        } catch {
            // ignore transient polling failure
        }
    }

    useEffect(() => {
        if (!open || !accessToken || group) return;
        let cancelled = false;

        async function loadRestaurants() {
            setLoadingRestaurants(true);
            setError("");
            try {
                const res = await fetch(
                    "/api/restaurants?openOnly=true&limit=100",
                    {
                        headers: { Authorization: `Bearer ${accessToken}` },
                    }
                );
                const data = await res.json();
                if (!cancelled && res.ok && Array.isArray(data.restaurants)) {
                    setRestaurants(data.restaurants);
                    setSelectedRestId((prev) => {
                        if (
                            prev &&
                            data.restaurants.some(
                                (r: RestaurantOption) => r.external_id === prev
                            )
                        ) {
                            return prev;
                        }
                        if (
                            restaurantExternalId &&
                            data.restaurants.some(
                                (r: RestaurantOption) =>
                                    r.external_id === restaurantExternalId
                            )
                        ) {
                            return restaurantExternalId;
                        }
                        return "";
                    });
                } else if (!cancelled && !res.ok) {
                    setError(
                        data.message || "Could not load open restaurants."
                    );
                }
            } catch {
                if (!cancelled) {
                    setError("Could not load restaurants. Please try again.");
                }
            } finally {
                if (!cancelled) setLoadingRestaurants(false);
            }
        }

        void loadRestaurants();
        return () => {
            cancelled = true;
        };
    }, [open, accessToken, city, group, restaurantExternalId]);

    useEffect(() => {
        if (!open || !group?.code) return;
        const id = window.setInterval(() => {
            void refreshGroup(group.code);
        }, 4000);
        return () => window.clearInterval(id);
    }, [open, group?.code]);

    const filteredRestaurants = useMemo(() => {
        const q = restaurantSearch.trim().toLowerCase();
        if (!q) return restaurants;
        return restaurants.filter((r) => {
            const nameMatch = r.name.toLowerCase().includes(q);
            const cuisineMatch = Array.isArray(r.cuisine)
                ? r.cuisine.some((c) => c.toLowerCase().includes(q))
                : false;
            return nameMatch || cuisineMatch;
        });
    }, [restaurants, restaurantSearch]);

    const selectedRestaurant = useMemo(
        () => restaurants.find((r) => r.external_id === selectedRestId) ?? null,
        [restaurants, selectedRestId]
    );

    if (!open) return null;

    async function handleCreate() {
        if (!selectedRestId) {
            setError("Please select a restaurant first.");
            return;
        }
        setCreating(true);
        setError("");
        try {
            const res = await fetch("/api/group-order", {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    host_name: hostName || "Host",
                    restaurant_external_id: selectedRestId,
                }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.message || "Unable to start group order.");
            }
            setGroup(data.group_order);
            setShareUrl(data.share_url);
            onToast(
                "success",
                `Group order link ready for ${data.group_order.restaurant_name}!`
            );
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to create link.");
        } finally {
            setCreating(false);
        }
    }

    function handleChangeRestaurant() {
        if (group?.restaurant_external_id) {
            setSelectedRestId(group.restaurant_external_id);
        }
        setGroup(null);
        setShareUrl("");
        setCopied(false);
        setError("");
    }

    async function handleCopy() {
        if (!shareUrl) return;
        try {
            await navigator.clipboard.writeText(shareUrl);
            setCopied(true);
            onToast("success", "Group order link copied!");
            window.setTimeout(() => setCopied(false), 2000);
        } catch {
            onToast("error", "Could not copy link.");
        }
    }

    async function handleImport() {
        if (!group || importing) return;
        setImporting(true);
        setError("");
        try {
            const res = await fetch(
                `/api/group-order/${encodeURIComponent(group.code)}/import`,
                {
                    method: "POST",
                    headers: { Authorization: `Bearer ${accessToken}` },
                }
            );
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.message || "Unable to import items.");
            }
            onToast("success", data.message || "Group items imported to cart!");
            if (Array.isArray(data.skipped) && data.skipped.length > 0) {
                onToast(
                    "info",
                    `${data.skipped.length} item(s) skipped due to your dietary/allergen guardrails.`
                );
            }
            onImportedToCart();
            onClose();
        } catch (err) {
            setError(err instanceof Error ? err.message : "Import failed.");
        } finally {
            setImporting(false);
        }
    }

    return (
        <div
            className="tg-modal-overlay"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-label="Group Order"
        >
            <div className="tg-modal" onClick={(e) => e.stopPropagation()}>
                <div className="tg-modal-header">
                    <div>
                        <span className="section-kicker">
                            <Users size={13} /> ORDER TOGETHER
                        </span>
                        <h2>Group Order</h2>
                    </div>
                    <button
                        type="button"
                        className="icon-circle-btn"
                        onClick={onClose}
                        aria-label="Close group order"
                    >
                        <X size={20} />
                    </button>
                </div>

                {!group ? (
                    <div className="checkout-body">
                        <div className="group-picker-intro">
                            <p>
                                Pick the restaurant you want to order from
                                {city ? ` in ${city}` : ""}, then create a
                                shareable link so friends can add their dishes.
                            </p>
                        </div>

                        <div className="group-search-wrap">
                            <Search size={15} />
                            <input
                                type="text"
                                value={restaurantSearch}
                                onChange={(e) => setRestaurantSearch(e.target.value)}
                                placeholder="Search restaurants or cuisines..."
                                aria-label="Search restaurants for group order"
                            />
                            {restaurantSearch && (
                                <button
                                    type="button"
                                    className="group-search-clear"
                                    onClick={() => setRestaurantSearch("")}
                                    aria-label="Clear restaurant search"
                                >
                                    <X size={14} />
                                </button>
                            )}
                        </div>

                        <div
                            className="group-restaurant-list"
                            role="radiogroup"
                            aria-label="Select a restaurant"
                        >
                            {loadingRestaurants ? (
                                <div className="group-picker-empty">
                                    Loading open restaurants…
                                </div>
                            ) : filteredRestaurants.length === 0 ? (
                                <div className="group-picker-empty">
                                    <Store size={18} />
                                    <span>
                                        {restaurants.length === 0
                                            ? "No open restaurants found in your city right now."
                                            : "No restaurants match your search."}
                                    </span>
                                </div>
                            ) : (
                                filteredRestaurants.map((rest) => {
                                    const active =
                                        selectedRestId === rest.external_id;
                                    const cuisineLabel = Array.isArray(rest.cuisine)
                                        ? rest.cuisine.join(", ")
                                        : "";
                                    return (
                                        <button
                                            key={rest.external_id}
                                            type="button"
                                            role="radio"
                                            aria-checked={active}
                                            className={`group-restaurant-option${active ? " selected" : ""}`}
                                            onClick={() => {
                                                setSelectedRestId(rest.external_id);
                                                setError("");
                                            }}
                                        >
                                            <div className="group-restaurant-meta">
                                                <strong>{rest.name}</strong>
                                                <span>
                                                    {cuisineLabel || "Multi-cuisine"} ·{" "}
                                                    {formatPriceBand(rest.price_band)}
                                                </span>
                                            </div>
                                            <div className="group-restaurant-right">
                                                <span className="group-restaurant-rating">
                                                    <Star size={12} fill="currentColor" />
                                                    {Number(rest.rating).toFixed(1)}
                                                </span>
                                                <span
                                                    className={`group-radio-dot${active ? " active" : ""}`}
                                                    aria-hidden="true"
                                                >
                                                    {active && <Check size={12} />}
                                                </span>
                                            </div>
                                        </button>
                                    );
                                })
                            )}
                        </div>

                        {error && (
                            <div className="tg-inline-alert error">
                                <AlertCircle size={16} />
                                <span>{error}</span>
                            </div>
                        )}

                        <div className="checkout-actions">
                            <button
                                type="button"
                                className="outline-button"
                                onClick={onClose}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                className="primary-button"
                                disabled={
                                    creating || !accessToken || !selectedRestId
                                }
                                onClick={handleCreate}
                            >
                                {creating
                                    ? "Creating link..."
                                    : selectedRestaurant
                                      ? `Create Link · ${selectedRestaurant.name}`
                                      : "Select a Restaurant"}
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="checkout-body">
                        <div className="group-share-box">
                            <div className="group-share-header">
                                <div>
                                    <small>Restaurant</small>
                                    <strong>{group.restaurant_name}</strong>
                                </div>
                                <button
                                    type="button"
                                    className="mini-refresh-btn"
                                    onClick={handleChangeRestaurant}
                                >
                                    <ArrowLeftRight size={12} /> Change
                                </button>
                            </div>
                            <div className="group-link-row">
                                <input type="text" readOnly value={shareUrl} />
                                <button
                                    type="button"
                                    className="outline-button"
                                    onClick={handleCopy}
                                >
                                    {copied ? <Check size={15} /> : <Copy size={15} />}
                                    {copied ? "Copied" : "Copy"}
                                </button>
                                <a
                                    href={`/group/${group.code}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="outline-button"
                                    aria-label="Open shared page"
                                >
                                    <ExternalLink size={15} />
                                </a>
                            </div>
                        </div>

                        <div className="checkout-items-box">
                            <div className="checkout-box-title">
                                <Users size={15} />
                                <span>Friends&apos; Picks ({group.items.length})</span>
                                <button
                                    type="button"
                                    className="mini-refresh-btn"
                                    style={{ marginLeft: "auto" }}
                                    onClick={() => void refreshGroup(group.code)}
                                >
                                    <RefreshCw size={12} /> Sync
                                </button>
                            </div>

                            {group.items.length === 0 ? (
                                <p style={{ fontSize: 13, color: "var(--ink-muted)", margin: "6px 0" }}>
                                    Waiting for friends to open the link and add dishes…
                                    (auto-syncs every 4s)
                                </p>
                            ) : (
                                <>
                                    {group.items.map((item) => (
                                        <div className="checkout-item-row" key={item.id}>
                                            <span>
                                                <strong>{item.member_name}:</strong>{" "}
                                                {item.quantity}× {item.dish_name}
                                            </span>
                                            <strong>
                                                ₹{(item.unit_price * item.quantity).toFixed(0)}
                                            </strong>
                                        </div>
                                    ))}
                                    <div className="checkout-divider" />
                                    <div className="summary-row summary-total">
                                        <span>Group subtotal</span>
                                        <strong>₹{Number(group.total).toFixed(2)}</strong>
                                    </div>
                                </>
                            )}
                        </div>

                        {error && (
                            <div className="tg-inline-alert error">
                                <AlertCircle size={16} />
                                <span>{error}</span>
                            </div>
                        )}

                        <div className="checkout-actions">
                            <button type="button" className="outline-button" onClick={onClose}>
                                Close
                            </button>
                            <button
                                type="button"
                                className="primary-button"
                                disabled={importing || group.items.length === 0}
                                onClick={handleImport}
                            >
                                <ShoppingBag size={16} />
                                {importing ? "Importing..." : "Import Group to My Cart"}
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
