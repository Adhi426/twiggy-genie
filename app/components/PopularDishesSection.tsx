"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import {
    AlertCircle,
    CheckCircle2,
    Clock,
    Flame,
    Heart,
    Leaf,
    Plus,
    Star,
    Store,
} from "lucide-react";
import {
    formatSpiceLevel,
    type CartRestaurant,
    type Dish,
} from "../lib/types";
import { getDishImage } from "../lib/foodImages";

interface PopularDishesSectionProps {
    accessToken: string;
    city: string;
    cartCount: number;
    cartRestaurant: CartRestaurant | null;
    favoriteDishIds: string[];
    onToggleFavoriteDish: (id: string, name: string) => void;
    onClearCartAndAdd: (dish: Dish, quantity: number) => Promise<void>;
    onCartUpdated: () => void;
    onToast: (type: "success" | "error" | "info", text: string) => void;
}

const LOCAL_FALLBACK = "/images/food-fallback.svg";

export default function PopularDishesSection({
    accessToken,
    city,
    cartCount,
    cartRestaurant,
    favoriteDishIds,
    onToggleFavoriteDish,
    onClearCartAndAdd,
    onCartUpdated,
    onToast,
}: PopularDishesSectionProps) {
    const [dishes, setDishes] = useState<Dish[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [addingId, setAddingId] = useState<string | null>(null);
    const [brokenImgs, setBrokenImgs] = useState<Record<string, boolean>>({});
    const [feedback, setFeedback] = useState<
        Record<string, { type: "success" | "error"; text: string }>
    >({});
    const [pendingReplace, setPendingReplace] = useState<Dish | null>(null);
    const [replacing, setReplacing] = useState(false);

    useEffect(() => {
        if (!accessToken) return;
        let cancelled = false;

        async function loadPopular() {
            setLoading(true);
            setError("");

            try {
                const response = await fetch("/api/dishes/popular?limit=8", {
                    headers: { Authorization: `Bearer ${accessToken}` },
                });
                const data = await response.json();
                if (cancelled) return;

                if (!response.ok || data.success !== true) {
                    throw new Error(
                        data.message || "Unable to load popular dishes."
                    );
                }

                setDishes(Array.isArray(data.dishes) ? data.dishes : []);
            } catch (err) {
                if (!cancelled) {
                    setError(
                        err instanceof Error
                            ? err.message
                            : "Unable to load popular dishes."
                    );
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        loadPopular();
        return () => {
            cancelled = true;
        };
    }, [accessToken]);

    async function handleQuickAdd(dish: Dish) {
        if (addingId) return;

        if (
            cartCount > 0 &&
            cartRestaurant &&
            dish.restaurant &&
            cartRestaurant.external_id !== dish.restaurant.external_id
        ) {
            setPendingReplace(dish);
            return;
        }

        setAddingId(dish.id);
        setFeedback((prev) => {
            const copy = { ...prev };
            delete copy[dish.id];
            return copy;
        });

        try {
            const response = await fetch("/api/cart", {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    dish_id: dish.external_id || dish.id,
                    quantity: 1,
                }),
            });
            const data = await response.json();
            if (!response.ok || data.success !== true) {
                throw new Error(data.message || "Unable to add dish.");
            }
            setFeedback((prev) => ({
                ...prev,
                [dish.id]: { type: "success", text: "Added!" },
            }));
            onToast("success", `Added ${dish.name} to cart`);
            onCartUpdated();
        } catch (err) {
            const msg = err instanceof Error ? err.message : "Failed to add.";
            setFeedback((prev) => ({
                ...prev,
                [dish.id]: { type: "error", text: msg },
            }));
            onToast("error", msg);
        } finally {
            setAddingId(null);
        }
    }

    async function confirmReplace() {
        if (!pendingReplace || replacing) return;
        setReplacing(true);
        try {
            await onClearCartAndAdd(pendingReplace, 1);
            setPendingReplace(null);
        } catch (err) {
            onToast(
                "error",
                err instanceof Error ? err.message : "Unable to switch cart."
            );
        } finally {
            setReplacing(false);
        }
    }

    if (!loading && !error && dishes.length === 0) return null;

    return (
        <section className="popular-dishes-section" id="popular-dishes">
            <div className="section-heading left-aligned">
                <span className="section-kicker">
                    <Flame size={14} /> TRENDING IN {city.toUpperCase()}
                </span>
                <h2>
                    Popular dishes <span>loved right now.</span>
                </h2>
                <p>
                    Real top-rated dishes from open restaurants matching your
                    dietary preferences.
                </p>
            </div>

            {loading ? (
                <div className="popular-dishes-grid">
                    {Array.from({ length: 4 }).map((_, i) => (
                        <div className="skeleton-dish-card" key={i} />
                    ))}
                </div>
            ) : error ? (
                <div className="tg-inline-alert error">
                    <AlertCircle size={16} />
                    <span>{error}</span>
                </div>
            ) : (
                <div className="popular-dishes-grid">
                    {dishes.map((dish) => {
                        const spice = formatSpiceLevel(dish.spice_level);
                        const fb = feedback[dish.id];
                        const favKey = dish.external_id || dish.id;
                        const isFav = favoriteDishIds.includes(favKey);

                        return (
                            <article className="popular-dish-card" key={dish.id}>
                                <div className="popular-dish-media">
                                    <Image
                                        src={
                                            brokenImgs[dish.id]
                                                ? LOCAL_FALLBACK
                                                : getDishImage(dish.name)
                                        }
                                        alt={dish.name}
                                        fill
                                        sizes="(max-width: 680px) 100vw, (max-width: 1180px) 50vw, 25vw"
                                        className="object-cover"
                                        onError={() =>
                                            setBrokenImgs((prev) => ({
                                                ...prev,
                                                [dish.id]: true,
                                            }))
                                        }
                                    />
                                    <span
                                        className={`diet-indicator ${
                                            dish.diet_type === "nonveg"
                                                ? "nonveg"
                                                : dish.diet_type === "egg"
                                                  ? "egg"
                                                  : "veg"
                                        }`}
                                    >
                                        {dish.diet_type === "nonveg"
                                            ? "● Non-Veg"
                                            : dish.diet_type === "egg"
                                              ? "● Egg"
                                              : "● Veg"}
                                    </span>

                                    <button
                                        type="button"
                                        className={`fav-heart-btn ${isFav ? "active" : ""}`}
                                        onClick={() =>
                                            onToggleFavoriteDish(favKey, dish.name)
                                        }
                                        aria-label={
                                            isFav
                                                ? `Remove ${dish.name} from favorites`
                                                : `Save ${dish.name} to favorites`
                                        }
                                    >
                                        <Heart
                                            size={14}
                                            fill={isFav ? "currentColor" : "none"}
                                        />
                                    </button>

                                    {dish.rating != null && (
                                        <span className="popular-rating-chip">
                                            <Star size={11} fill="currentColor" />
                                            {Number(dish.rating).toFixed(1)}
                                        </span>
                                    )}
                                </div>

                                <div className="popular-dish-body">
                                    <h3>{dish.name}</h3>
                                    {dish.restaurant && (
                                        <p className="popular-dish-rest">
                                            <Store size={12} />{" "}
                                            {dish.restaurant.name}
                                        </p>
                                    )}

                                    <div className="popular-dish-tags">
                                        {dish.jain_friendly && (
                                            <span className="tag-jain">
                                                <Leaf size={11} /> Jain
                                            </span>
                                        )}
                                        {spice && (
                                            <span className={`tag-spice ${spice.tone}`}>
                                                {spice.label}
                                            </span>
                                        )}
                                        {dish.prep_time != null && (
                                            <span>
                                                <Clock size={11} /> {dish.prep_time}m
                                            </span>
                                        )}
                                    </div>

                                    <div className="popular-dish-footer">
                                        <strong>₹{Number(dish.price).toFixed(0)}</strong>
                                        <button
                                            type="button"
                                            className="quick-add-btn"
                                            disabled={addingId === dish.id}
                                            onClick={() => handleQuickAdd(dish)}
                                        >
                                            {addingId === dish.id ? (
                                                "Adding..."
                                            ) : (
                                                <>
                                                    <Plus size={14} /> Add
                                                </>
                                            )}
                                        </button>
                                    </div>

                                    {fb && (
                                        <div
                                            className={
                                                fb.type === "success"
                                                    ? "menu-success"
                                                    : "menu-add-error"
                                            }
                                        >
                                            {fb.type === "success" ? (
                                                <CheckCircle2 size={13} />
                                            ) : (
                                                <AlertCircle size={13} />
                                            )}
                                            <span>{fb.text}</span>
                                        </div>
                                    )}
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}

            {pendingReplace && (
                <div
                    className="nested-confirm-overlay"
                    onClick={() => (replacing ? undefined : setPendingReplace(null))}
                >
                    <div
                        className="nested-confirm-card"
                        onClick={(e) => e.stopPropagation()}
                        role="alertdialog"
                        aria-modal="true"
                        aria-label="Replace cart items?"
                    >
                        <h3>Replace cart items?</h3>
                        <p>
                            Your cart has dishes from{" "}
                            <strong>{cartRestaurant?.name}</strong>. Clear your cart and
                            add <strong>{pendingReplace.name}</strong> from{" "}
                            <strong>{pendingReplace.restaurant?.name}</strong> instead?
                        </p>
                        <div className="checkout-actions">
                            <button
                                type="button"
                                className="outline-button"
                                disabled={replacing}
                                onClick={() => setPendingReplace(null)}
                            >
                                Keep current cart
                            </button>
                            <button
                                type="button"
                                className="primary-button"
                                disabled={replacing}
                                onClick={confirmReplace}
                            >
                                {replacing ? "Switching..." : "Clear & add dish"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
}
