"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
    AlertCircle,
    ArrowLeft,
    CheckCircle2,
    Plus,
    Trash2,
    Users,
    Utensils,
} from "lucide-react";

interface GroupItem {
    id: string;
    member_name: string;
    dish_id: string;
    dish_name: string;
    unit_price: number;
    quantity: number;
    diet_type: string;
}

interface MenuDish {
    id: string;
    external_id: string;
    name: string;
    price: number;
    diet_type: string;
    jain_friendly: boolean;
    rating: number | null;
}

interface GroupData {
    code: string;
    host_name: string;
    city: string;
    restaurant_name: string;
    items: GroupItem[];
    item_count: number;
    total: number;
}

export default function GroupOrderClient({ code }: { code: string }) {
    const [group, setGroup] = useState<GroupData | null>(null);
    const [menu, setMenu] = useState<MenuDish[]>([]);
    const [friendName, setFriendName] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [feedback, setFeedback] = useState("");
    const [addingId, setAddingId] = useState<string | null>(null);

    const loadGroup = useCallback(async () => {
        try {
            const res = await fetch(`/api/group-order/${encodeURIComponent(code)}`);
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.message || "Group order not found.");
            }
            setGroup(data.group_order);
            setMenu(Array.isArray(data.menu) ? data.menu : []);
            setError("");
        } catch (err) {
            setError(err instanceof Error ? err.message : "Unable to load group order.");
        } finally {
            setLoading(false);
        }
    }, [code]);

    useEffect(() => {
        let cancelled = false;

        async function fetchInitial() {
            try {
                const res = await fetch(`/api/group-order/${encodeURIComponent(code)}`);
                const data = await res.json();
                if (cancelled) return;
                if (!res.ok || !data.success) {
                    throw new Error(data.message || "Group order not found.");
                }
                setGroup(data.group_order);
                setMenu(Array.isArray(data.menu) ? data.menu : []);
                setError("");
            } catch (err) {
                if (!cancelled) {
                    setError(
                        err instanceof Error ? err.message : "Unable to load group order."
                    );
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        void fetchInitial();
        const id = window.setInterval(() => {
            void fetchInitial();
        }, 5000);
        return () => {
            cancelled = true;
            window.clearInterval(id);
        };
    }, [code]);

    async function handleAdd(dish: MenuDish) {
        if (!friendName.trim()) {
            setError("Please enter your name at the top before adding dishes.");
            return;
        }
        setAddingId(dish.external_id);
        setError("");
        setFeedback("");
        try {
            const res = await fetch(
                `/api/group-order/${encodeURIComponent(code)}/items`,
                {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        member_name: friendName.trim(),
                        dish_id: dish.external_id,
                        quantity: 1,
                    }),
                }
            );
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.message || "Could not add dish.");
            }
            setFeedback(`Added ${dish.name} for ${friendName.trim()}!`);
            await loadGroup();
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to add dish.");
        } finally {
            setAddingId(null);
        }
    }

    async function handleRemove(itemId: string) {
        try {
            await fetch(
                `/api/group-order/${encodeURIComponent(code)}/items?item_id=${encodeURIComponent(itemId)}`,
                { method: "DELETE" }
            );
            await loadGroup();
        } catch {}
    }

    return (
        <main className="group-page-shell">
            <header className="group-page-header">
                <Link href="/" className="brand">
                    <span className="brand-icon">
                        <Utensils size={19} />
                    </span>
                    <span>
                        twiggy<span className="brand-highlight">genie.</span>
                    </span>
                </Link>
                <Link href="/" className="outline-button">
                    <ArrowLeft size={15} /> Back to app
                </Link>
            </header>

            <div className="group-page-container">
                {loading ? (
                    <div className="restaurant-state">
                        <div className="restaurant-loader" />
                        <p>Loading shared group order…</p>
                    </div>
                ) : !group ? (
                    <div className="restaurant-state">
                        <AlertCircle size={38} className="empty-icon-coral" />
                        <h2>{error || "Group order not found"}</h2>
                        <Link href="/" className="primary-button">
                            Go to Twiggy Genie
                        </Link>
                    </div>
                ) : (
                    <>
                        <section className="group-hero-card">
                            <span className="section-kicker">
                                <Users size={14} /> GROUP ORDER · #{group.code}
                            </span>
                            <h1>{group.restaurant_name}</h1>
                            <p>
                                Hosted by <strong>{group.host_name}</strong> in{" "}
                                {group.city}. Enter your name and add your dishes below!
                            </p>

                            <label className="tg-field" style={{ maxWidth: 320, marginTop: 16 }}>
                                <span>Your name</span>
                                <input
                                    type="text"
                                    value={friendName}
                                    onChange={(e) => setFriendName(e.target.value)}
                                    placeholder="e.g. Priya"
                                />
                            </label>
                        </section>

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

                        <div className="group-layout-grid">
                            <section className="group-menu-col">
                                <h2>Menu</h2>
                                <div className="group-dish-list">
                                    {menu.map((dish) => (
                                        <div className="group-dish-row" key={dish.external_id}>
                                            <div>
                                                <strong>{dish.name}</strong>
                                                <small>
                                                    ₹{dish.price.toFixed(0)} ·{" "}
                                                    {dish.diet_type.toUpperCase()}
                                                    {dish.jain_friendly ? " · Jain" : ""}
                                                </small>
                                            </div>
                                            <button
                                                type="button"
                                                className="quick-add-btn"
                                                disabled={addingId === dish.external_id}
                                                onClick={() => void handleAdd(dish)}
                                            >
                                                <Plus size={14} />
                                                {addingId === dish.external_id ? "..." : "Add"}
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </section>

                            <aside className="group-cart-col">
                                <h2>Group Bag ({group.item_count})</h2>
                                {group.items.length === 0 ? (
                                    <p style={{ color: "var(--ink-muted)", fontSize: 13.5 }}>
                                        No dishes added yet. Be the first!
                                    </p>
                                ) : (
                                    <>
                                        {group.items.map((item) => (
                                            <div className="group-bag-row" key={item.id}>
                                                <div>
                                                    <strong>{item.dish_name}</strong>
                                                    <small>
                                                        {item.member_name} · {item.quantity}× ₹
                                                        {item.unit_price.toFixed(0)}
                                                    </small>
                                                </div>
                                                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                                    <strong>
                                                        ₹{(item.unit_price * item.quantity).toFixed(0)}
                                                    </strong>
                                                    <button
                                                        type="button"
                                                        className="cart-remove-btn"
                                                        onClick={() => void handleRemove(item.id)}
                                                        aria-label="Remove item"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                        <div className="checkout-divider" />
                                        <div className="summary-row summary-total">
                                            <span>Group subtotal</span>
                                            <strong>₹{group.total.toFixed(2)}</strong>
                                        </div>
                                    </>
                                )}
                            </aside>
                        </div>
                    </>
                )}
            </div>
        </main>
    );
}
