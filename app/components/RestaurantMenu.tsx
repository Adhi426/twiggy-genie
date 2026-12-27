"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import {
    AlertCircle,
    ArrowLeft,
    CheckCircle2,
    Clock,
    Flame,
    Heart,
    Leaf,
    MapPin,
    Minus,
    Plus,
    RefreshCw,
    Search,
    ShieldAlert,
    ShoppingBag,
    Star,
    X,
} from "lucide-react";
import {
    formatSpiceLevel,
    groupDishesByBaseName,
    type CartItem,
    type CartRestaurant,
    type Dish,
    type Restaurant,
} from "../lib/types";
import {
    getDishCategory,
    getDishImage,
    getRestaurantImage,
} from "../lib/foodImages";

interface RestaurantMenuProps {
    restaurant: Restaurant;
    accessToken: string;
    cartItems: CartItem[];
    cartRestaurant: CartRestaurant | null;
    cartCount: number;
    favoriteDishIds: string[];
    onToggleFavoriteDish: (dishId: string, dishName: string) => void;
    onUpdateCartQuantity: (dishId: string, quantity: number) => Promise<void>;
    onClearCartAndAdd: (dish: Dish, quantity: number) => Promise<void>;
    onClose: () => void;
    onCartUpdated: () => void;
    onOpenCart: () => void;
    onToast: (type: "success" | "error" | "info", text: string) => void;
}

interface DishFeedback {
    type: "success" | "error";
    text: string;
}

const LOCAL_FALLBACK = "/images/food-fallback.svg";

// Menu cache per user token + restaurant ID
const menuCache = new Map<string, { dishes: Dish[]; fetchedAt: number }>();
const CACHE_DURATION = 2 * 60 * 1000;

export default function RestaurantMenu({
    restaurant,
    accessToken,
    cartItems,
    cartRestaurant,
    cartCount,
    favoriteDishIds,
    onToggleFavoriteDish,
    onUpdateCartQuantity,
    onClearCartAndAdd,
    onClose,
    onCartUpdated,
    onOpenCart,
    onToast,
}: RestaurantMenuProps) {
    const [dishes, setDishes] = useState<Dish[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [refreshNonce, setRefreshNonce] = useState(0);

    const [search, setSearch] = useState("");
    const [selectedCategory, setSelectedCategory] = useState("All");
    const [dietFilter, setDietFilter] = useState<"all" | "veg" | "nonveg" | "jain">("all");
    const [maxPrice, setMaxPrice] = useState<number>(0);
    const [spiceFilter, setSpiceFilter] = useState<"all" | "mild" | "medium" | "hot">("all");
    const [maxPrep, setMaxPrep] = useState<number>(0);

    const [selectedVariantByGroup, setSelectedVariantByGroup] = useState<Record<string, string>>({});
    const [addingDish, setAddingDish] = useState<string | null>(null);
    const [feedbackByDish, setFeedbackByDish] = useState<Record<string, DishFeedback>>({});
    const [brokenImgs, setBrokenImgs] = useState<Record<string, boolean>>({});

    const [pendingReplace, setPendingReplace] = useState<{ dish: Dish; quantity: number } | null>(null);
    const [replacing, setReplacing] = useState(false);

    useEffect(() => {
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.body.style.overflow = previousOverflow;
        };
    }, []);

    useEffect(() => {
        let cancelled = false;

        async function fetchMenu() {
            const cacheKey = `${accessToken}:${restaurant.external_id}`;
            const cached = menuCache.get(cacheKey);
            const bypass = refreshNonce > 0;

            if (!bypass && cached) {
                setDishes(cached.dishes);
                setLoading(false);
            } else {
                if (!cached) setDishes([]);
                setLoading(true);
            }

            setError("");

            if (!bypass && cached && Date.now() - cached.fetchedAt < CACHE_DURATION) {
                return;
            }

            try {
                const response = await fetch(
                    `/api/menu?restaurant_id=${encodeURIComponent(restaurant.external_id)}`,
                    {
                        headers: { Authorization: `Bearer ${accessToken}` },
                    }
                );

                const data = await response.json();

                if (!response.ok || !data.success) {
                    throw new Error(data.message || "Unable to load menu.");
                }

                if (cancelled) return;

                const freshDishes: Dish[] = Array.isArray(data.dishes) ? data.dishes : [];
                menuCache.set(cacheKey, { dishes: freshDishes, fetchedAt: Date.now() });
                setDishes(freshDishes);
                setError("");
            } catch (err) {
                if (!cancelled) {
                    setError(err instanceof Error ? err.message : "Unable to load menu.");
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        fetchMenu();
        return () => {
            cancelled = true;
        };
    }, [restaurant.external_id, accessToken, refreshNonce]);

    const categories = useMemo(() => {
        const cats = new Set(dishes.map((d) => getDishCategory(d.name)));
        return ["All", ...Array.from(cats).sort()];
    }, [dishes]);

    const filteredDishes = useMemo(() => {
        const q = search.trim().toLowerCase();
        return dishes.filter((dish) => {
            const matchesSearch =
                !q ||
                dish.name.toLowerCase().includes(q) ||
                dish.description?.toLowerCase().includes(q);
            const matchesCategory =
                selectedCategory === "All" ||
                getDishCategory(dish.name) === selectedCategory;
            const matchesDiet =
                dietFilter === "all" ||
                (dietFilter === "veg" && dish.diet_type === "veg") ||
                (dietFilter === "nonveg" && dish.diet_type !== "veg") ||
                (dietFilter === "jain" && dish.jain_friendly);
            const matchesPrice = maxPrice === 0 || Number(dish.price) <= maxPrice;
            const spiceTone = formatSpiceLevel(dish.spice_level)?.tone;
            const matchesSpice = spiceFilter === "all" || spiceTone === spiceFilter;
            const matchesPrep =
                maxPrep === 0 || (dish.prep_time != null && dish.prep_time <= maxPrep);

            return (
                matchesSearch &&
                matchesCategory &&
                matchesDiet &&
                matchesPrice &&
                matchesSpice &&
                matchesPrep
            );
        });
    }, [dishes, search, selectedCategory, dietFilter, maxPrice, spiceFilter, maxPrep]);

    const dishGroups = useMemo(
        () => groupDishesByBaseName(filteredDishes),
        [filteredDishes]
    );

    const cartQtyByDishId = useMemo(() => {
        const map = new Map<string, number>();
        for (const item of cartItems) {
            if (item.dish_id) map.set(item.dish_id, item.quantity);
            if (item.database_dish_id) map.set(item.database_dish_id, item.quantity);
        }
        return map;
    }, [cartItems]);

    function getDishCartQty(dish: Dish): number {
        return cartQtyByDishId.get(dish.external_id) ?? cartQtyByDishId.get(dish.id) ?? 0;
    }

    async function handleCartStep(dish: Dish, nextQty: number) {
        if (addingDish) return;
        const safeQty = Math.max(0, Math.min(20, nextQty));
        setAddingDish(dish.id);
        setFeedbackByDish((previous) => {
            const copy = { ...previous };
            delete copy[dish.id];
            return copy;
        });

        try {
            await onUpdateCartQuantity(dish.external_id || dish.id, safeQty);
            setFeedbackByDish((previous) => ({
                ...previous,
                [dish.id]: {
                    type: "success",
                    text: safeQty === 0 ? "Removed from cart" : `${safeQty}× in cart`,
                },
            }));
        } catch (err) {
            const msg = err instanceof Error ? err.message : "Unable to update cart.";
            setFeedbackByDish((previous) => ({
                ...previous,
                [dish.id]: { type: "error", text: msg },
            }));
            onToast("error", msg);
        } finally {
            setAddingDish(null);
        }
    }

    async function performAdd(dish: Dish, quantity: number) {
        setAddingDish(dish.id);
        setFeedbackByDish((previous) => {
            const copy = { ...previous };
            delete copy[dish.id];
            return copy;
        });

        try {
            const response = await fetch("/api/cart", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${accessToken}`,
                },
                body: JSON.stringify({
                    dish_id: dish.external_id || dish.id,
                    quantity,
                }),
            });

            const data = await response.json();

            if (!response.ok || data.success !== true) {
                throw new Error(data.message || "Unable to add item to cart.");
            }

            setFeedbackByDish((previous) => ({
                ...previous,
                [dish.id]: {
                    type: "success",
                    text: `Added ${quantity}× to cart`,
                },
            }));
            onToast("success", `Added ${quantity}× ${dish.name} to cart`);
            onCartUpdated();
        } catch (err) {
            const msg =
                err instanceof Error ? err.message : "Unable to add item to cart.";
            setFeedbackByDish((previous) => ({
                ...previous,
                [dish.id]: { type: "error", text: msg },
            }));
            onToast("error", msg);
        } finally {
            setAddingDish(null);
        }
    }

    async function handleAddToCart(dish: Dish) {
        if (addingDish) return;

        // Prompt user cleanly if active cart belongs to a different restaurant.
        if (
            cartCount > 0 &&
            cartRestaurant &&
            cartRestaurant.external_id !== restaurant.external_id
        ) {
            setPendingReplace({ dish, quantity: 1 });
            return;
        }

        await performAdd(dish, 1);
    }

    async function confirmReplaceCart() {
        if (!pendingReplace || replacing) return;
        setReplacing(true);
        try {
            await onClearCartAndAdd(pendingReplace.dish, pendingReplace.quantity);
            setFeedbackByDish((previous) => ({
                ...previous,
                [pendingReplace.dish.id]: {
                    type: "success",
                    text: `Switched cart & added ${pendingReplace.quantity}×`,
                },
            }));
            setPendingReplace(null);
        } catch (err) {
            onToast(
                "error",
                err instanceof Error ? err.message : "Unable to replace cart."
            );
        } finally {
            setReplacing(false);
        }
    }

    function resetAllFilters() {
        setSearch("");
        setSelectedCategory("All");
        setDietFilter("all");
        setMaxPrice(0);
        setSpiceFilter("all");
        setMaxPrep(0);
    }

    const bannerImage = getRestaurantImage(
        restaurant.name,
        restaurant.cuisine,
        restaurant.id
    );

    return (
        <div
            className="menu-overlay"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-label={`${restaurant.name} menu`}
        >
            <div className="menu-panel" onClick={(event) => event.stopPropagation()}>
                <div className="menu-header">
                    <button type="button" className="menu-back-button" onClick={onClose}>
                        <ArrowLeft size={17} />
                        Back to restaurants
                    </button>

                    <div className="menu-header-right">
                        <button
                            type="button"
                            className="menu-close-button"
                            onClick={() => setRefreshNonce((n) => n + 1)}
                            aria-label="Refresh menu"
                            title="Refresh menu"
                        >
                            <RefreshCw size={16} className={loading ? "spin" : ""} />
                        </button>
                        <button type="button" className="menu-cart-pill" onClick={onOpenCart}>
                            <ShoppingBag size={16} />
                            <span>Cart ({cartCount})</span>
                        </button>
                        <button
                            type="button"
                            className="menu-close-button"
                            onClick={onClose}
                            aria-label="Close menu"
                        >
                            <X size={20} />
                        </button>
                    </div>
                </div>

                <div className="menu-restaurant-banner">
                    <Image
                        src={bannerImage}
                        alt={restaurant.name}
                        fill
                        sizes="(max-width: 1120px) 100vw, 1120px"
                        className="menu-banner-bg"
                    />
                    <div className="menu-banner-overlay" />
                    <div className="menu-banner-content">
                        <div>
                            <span className="menu-banner-kicker">
                                {(restaurant.cuisine || ["Cuisine"]).join(" · ")}
                            </span>
                            <h2>{restaurant.name}</h2>
                            <p className="menu-banner-meta">
                                <span>
                                    <MapPin size={14} /> {restaurant.city}
                                </span>
                                {restaurant.rating != null && (
                                    <span className="menu-rating-pill">
                                        <Star size={13} fill="currentColor" />{" "}
                                        {Number(restaurant.rating).toFixed(1)}
                                    </span>
                                )}
                                {restaurant.open_hours && (
                                    <span>
                                        <Clock size={14} /> {restaurant.open_hours}
                                    </span>
                                )}
                            </p>
                        </div>

                        <span
                            className={`menu-open-status ${
                                restaurant.is_open ? "open" : "closed"
                            }`}
                        >
                            {restaurant.is_open ? "● Open now" : "● Currently closed"}
                        </span>
                    </div>
                </div>

                {/* Menu search & advanced filters */}
                <div className="menu-controls-bar">
                    <div className="menu-search-box">
                        <Search size={17} />
                        <input
                            type="text"
                            placeholder="Search dishes in this menu..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </div>

                    <div className="menu-filter-pills">
                        {(
                            [
                                { id: "all", label: "All" },
                                { id: "veg", label: "Veg" },
                                { id: "jain", label: "Jain" },
                                { id: "nonveg", label: "Egg / Non-Veg" },
                            ] as const
                        ).map((opt) => (
                            <button
                                key={opt.id}
                                type="button"
                                className={dietFilter === opt.id ? "active" : ""}
                                onClick={() => setDietFilter(opt.id)}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="menu-advanced-filters">
                    <select
                        value={maxPrice}
                        onChange={(e) => setMaxPrice(Number(e.target.value))}
                        aria-label="Filter by maximum price"
                    >
                        <option value={0}>Any price</option>
                        <option value={200}>Under ₹200</option>
                        <option value={300}>Under ₹300</option>
                        <option value={450}>Under ₹450</option>
                    </select>

                    <select
                        value={spiceFilter}
                        onChange={(e) =>
                            setSpiceFilter(
                                e.target.value as "all" | "mild" | "medium" | "hot"
                            )
                        }
                        aria-label="Filter by spice level"
                    >
                        <option value="all">Any spice</option>
                        <option value="mild">Mild / Not spicy</option>
                        <option value="medium">Medium</option>
                        <option value="hot">Spicy</option>
                    </select>

                    <select
                        value={maxPrep}
                        onChange={(e) => setMaxPrep(Number(e.target.value))}
                        aria-label="Filter by preparation time"
                    >
                        <option value={0}>Any prep time</option>
                        <option value={20}>≤ 20 mins</option>
                        <option value={30}>≤ 30 mins</option>
                    </select>

                    {(maxPrice > 0 || spiceFilter !== "all" || maxPrep > 0 || dietFilter !== "all" || search) && (
                        <button
                            type="button"
                            className="reset-mini-btn"
                            onClick={resetAllFilters}
                        >
                            Clear filters
                        </button>
                    )}
                </div>

                {categories.length > 2 && (
                    <div className="menu-category-strip">
                        {categories.map((cat) => (
                            <button
                                key={cat}
                                type="button"
                                className={selectedCategory === cat ? "active" : ""}
                                onClick={() => setSelectedCategory(cat)}
                            >
                                {cat}
                            </button>
                        ))}
                    </div>
                )}

                <div className="menu-section-heading">
                    <div>
                        <h3>Fresh from the kitchen</h3>
                        <p>
                            Variants grouped cleanly by dish · filtered safely for your
                            diet &amp; allergens.
                        </p>
                    </div>

                    <span className="menu-count">
                        {dishGroups.length} dishes ({filteredDishes.length} options)
                    </span>
                </div>

                {loading && dishes.length === 0 ? (
                    <div className="menu-dish-grid">
                        {Array.from({ length: 4 }).map((_, i) => (
                            <div className="skeleton-dish-card" key={i} />
                        ))}
                    </div>
                ) : error && dishes.length === 0 ? (
                    <div className="menu-empty">
                        <AlertCircle size={36} className="empty-icon-coral" />
                        <p>{error}</p>
                        <button type="button" onClick={onClose}>
                            Go back
                        </button>
                    </div>
                ) : dishGroups.length === 0 ? (
                    <div className="menu-empty">
                        <h3>No matching dishes</h3>
                        <p>Try widening your budget, spice or dietary filters.</p>
                        <button type="button" onClick={resetAllFilters}>
                            Reset filters
                        </button>
                    </div>
                ) : (
                    <>
                        {error && <p className="menu-inline-error">{error}</p>}

                        <div className="menu-dish-grid">
                            {dishGroups.map((group) => {
                                const activeDishId =
                                    selectedVariantByGroup[group.baseName] ||
                                    group.variants[0].dish.id;
                                const activeVariant =
                                    group.variants.find((v) => v.dish.id === activeDishId) ||
                                    group.variants[0];
                                const dish = activeVariant.dish;
                                const spice = formatSpiceLevel(dish.spice_level);
                                const feedback = feedbackByDish[dish.id];
                                const allergens = (dish.allergens || []).filter(Boolean);
                                const isFav = favoriteDishIds.includes(dish.external_id || dish.id);
                                const imgSrc = brokenImgs[dish.id]
                                    ? LOCAL_FALLBACK
                                    : getDishImage(group.baseName);

                                return (
                                    <article className="menu-dish-card" key={group.baseName}>
                                        <div className="menu-dish-image">
                                            <Image
                                                src={imgSrc}
                                                alt={group.baseName}
                                                fill
                                                sizes="(max-width: 700px) 100vw, 520px"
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
                                                    onToggleFavoriteDish(
                                                        dish.external_id || dish.id,
                                                        group.baseName
                                                    )
                                                }
                                                aria-label={
                                                    isFav
                                                        ? `Remove ${group.baseName} from favorites`
                                                        : `Save ${group.baseName} to favorites`
                                                }
                                            >
                                                <Heart
                                                    size={15}
                                                    fill={isFav ? "currentColor" : "none"}
                                                />
                                            </button>
                                        </div>

                                        <div className="menu-dish-content">
                                            <div className="menu-dish-title">
                                                <h4>{group.baseName}</h4>

                                                {dish.rating != null && (
                                                    <span className="menu-dish-rating">
                                                        <Star size={13} fill="currentColor" />
                                                        {Number(dish.rating).toFixed(1)}
                                                    </span>
                                                )}
                                            </div>

                                            <p className="menu-dish-description">
                                                {dish.description ||
                                                    `${getDishCategory(group.baseName)} specialty freshly prepared to order.`}
                                            </p>

                                            {/* Portion / Variant selector */}
                                            {group.variants.length > 1 && (
                                                <div
                                                    className="variant-pill-row"
                                                    role="radiogroup"
                                                    aria-label={`${group.baseName} portion size`}
                                                >
                                                    {group.variants.map((variant) => {
                                                        const active = variant.dish.id === dish.id;
                                                        return (
                                                            <button
                                                                key={variant.dish.id}
                                                                type="button"
                                                                role="radio"
                                                                aria-checked={active}
                                                                className={`variant-pill ${
                                                                    active ? "active" : ""
                                                                }`}
                                                                onClick={() =>
                                                                    setSelectedVariantByGroup(
                                                                        (prev) => ({
                                                                            ...prev,
                                                                            [group.baseName]:
                                                                                variant.dish.id,
                                                                        })
                                                                    )
                                                                }
                                                            >
                                                                <span>{variant.label}</span>
                                                                <strong>
                                                                    ₹{Number(variant.dish.price).toFixed(0)}
                                                                </strong>
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            )}

                                            <div className="menu-dish-tags">
                                                {dish.jain_friendly && (
                                                    <span className="tag-jain">
                                                        <Leaf size={12} /> Jain
                                                    </span>
                                                )}

                                                {spice && (
                                                    <span className={`tag-spice ${spice.tone}`}>
                                                        <Flame size={12} /> {spice.label}
                                                    </span>
                                                )}

                                                {dish.prep_time != null && (
                                                    <span>
                                                        <Clock size={12} /> {dish.prep_time} min
                                                    </span>
                                                )}
                                            </div>

                                            {allergens.length > 0 && (
                                                <div className="dish-allergen-note">
                                                    <ShieldAlert size={12} />
                                                    <span>Contains: {allergens.join(", ")}</span>
                                                </div>
                                            )}

                                            <div className="menu-dish-bottom">
                                                <strong className="menu-dish-price">
                                                    ₹{Number(dish.price).toFixed(0)}
                                                </strong>

                                                <div className="menu-add-controls">
                                                    {(() => {
                                                        const inCartQty = getDishCartQty(dish);
                                                        const busy = addingDish === dish.id;
                                                        if (inCartQty > 0) {
                                                            return (
                                                                <div className="quantity-control in-cart">
                                                                    <button
                                                                        type="button"
                                                                        disabled={busy || !restaurant.is_open}
                                                                        onClick={() =>
                                                                            handleCartStep(
                                                                                dish,
                                                                                inCartQty - 1
                                                                            )
                                                                        }
                                                                        aria-label="Decrease quantity in cart"
                                                                    >
                                                                        <Minus size={13} />
                                                                    </button>

                                                                    <span>{busy ? "…" : inCartQty}</span>

                                                                    <button
                                                                        type="button"
                                                                        disabled={
                                                                            busy ||
                                                                            inCartQty >= 20 ||
                                                                            !restaurant.is_open
                                                                        }
                                                                        onClick={() =>
                                                                            handleCartStep(
                                                                                dish,
                                                                                inCartQty + 1
                                                                            )
                                                                        }
                                                                        aria-label="Increase quantity in cart"
                                                                    >
                                                                        <Plus size={13} />
                                                                    </button>
                                                                </div>
                                                            );
                                                        }

                                                        return (
                                                            <button
                                                                type="button"
                                                                className="menu-add-button"
                                                                disabled={
                                                                    !restaurant.is_open ||
                                                                    addingDish !== null
                                                                }
                                                                onClick={() => handleAddToCart(dish)}
                                                            >
                                                                {busy ? (
                                                                    "Adding..."
                                                                ) : (
                                                                    <>
                                                                        <ShoppingBag size={14} /> Add
                                                                    </>
                                                                )}
                                                            </button>
                                                        );
                                                    })()}
                                                </div>
                                            </div>

                                            {feedback && (
                                                <div
                                                    className={
                                                        feedback.type === "success"
                                                            ? "menu-success"
                                                            : "menu-add-error"
                                                    }
                                                >
                                                    {feedback.type === "success" ? (
                                                        <CheckCircle2 size={14} />
                                                    ) : (
                                                        <AlertCircle size={14} />
                                                    )}
                                                    <span>{feedback.text}</span>
                                                </div>
                                            )}
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    </>
                )}

                {/* Replace cart confirmation dialog */}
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
                                Your cart currently contains dishes from{" "}
                                <strong>{cartRestaurant?.name}</strong>. Clear your cart
                                and add <strong>{pendingReplace.dish.name}</strong> from{" "}
                                <strong>{restaurant.name}</strong> instead?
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
                                    onClick={confirmReplaceCart}
                                >
                                    {replacing ? "Switching..." : "Clear & add dish"}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
