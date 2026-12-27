"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import {
    AlertCircle,
    ArrowUpRight,
    Clock,
    Heart,
    MapPin,
    RefreshCw,
    Search,
    ShoppingCart,
    Star,
    Utensils,
} from "lucide-react";
import RestaurantMenu from "./RestaurantMenu";
import {
    formatPriceBand,
    type CartItem,
    type CartRestaurant,
    type Dish,
    type Restaurant,
} from "../lib/types";
import { getRestaurantImage } from "../lib/foodImages";

interface RestaurantSectionProps {
    accessToken: string;
    city: string;
    cartCount: number;
    cartItems: CartItem[];
    cartRestaurant: CartRestaurant | null;
    search: string;
    onSearchChange: (value: string) => void;
    selectedCuisine: string;
    onCuisineChange: (value: string) => void;
    favoriteRestaurantIds: string[];
    favoriteDishIds: string[];
    onToggleFavoriteRestaurant: (id: string, name: string) => void;
    onToggleFavoriteDish: (id: string, name: string) => void;
    onUpdateCartQuantity: (dishId: string, quantity: number) => Promise<void>;
    onClearCartAndAdd: (dish: Dish, quantity: number) => Promise<void>;
    externalOpenRestaurantId?: string | null;
    onClearExternalOpenRestaurant?: () => void;
    onCartUpdated: () => void;
    onOpenCart: () => void;
    onToast: (type: "success" | "error" | "info", text: string) => void;
}

type SortOption = "rating" | "price_asc" | "price_desc";

export default function RestaurantSection({
    accessToken,
    city,
    cartCount,
    cartItems,
    cartRestaurant,
    search,
    onSearchChange,
    selectedCuisine,
    onCuisineChange,
    favoriteRestaurantIds,
    favoriteDishIds,
    onToggleFavoriteRestaurant,
    onToggleFavoriteDish,
    onUpdateCartQuantity,
    onClearCartAndAdd,
    externalOpenRestaurantId,
    onClearExternalOpenRestaurant,
    onCartUpdated,
    onOpenCart,
    onToast,
}: RestaurantSectionProps) {
    const [selectedRestaurant, setSelectedRestaurant] =
        useState<Restaurant | null>(null);
    const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
    const [openOnly, setOpenOnly] = useState(false);
    const [favoritesOnly, setFavoritesOnly] = useState(false);
    const [sortBy, setSortBy] = useState<SortOption>("rating");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [refreshNonce, setRefreshNonce] = useState(0);

    useEffect(() => {
        if (!accessToken) return;
        let cancelled = false;

        async function loadRestaurants() {
            setLoading(true);
            setError("");

            try {
                const response = await fetch(
                    `/api/restaurants?limit=100${openOnly ? "&openOnly=true" : ""}`,
                    {
                        headers: { Authorization: `Bearer ${accessToken}` },
                    }
                );

                const data = await response.json();
                if (cancelled) return;

                if (!response.ok || !data.success) {
                    throw new Error(data.message || "Unable to load restaurants.");
                }

                setRestaurants(
                    Array.isArray(data.restaurants) ? data.restaurants : []
                );
            } catch (err) {
                if (!cancelled) {
                    setError(
                        err instanceof Error ? err.message : "Something went wrong."
                    );
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        loadRestaurants();
        return () => {
            cancelled = true;
        };
    }, [accessToken, openOnly, refreshNonce]);

    const externalOpened = useMemo(() => {
        if (!externalOpenRestaurantId) return null;
        return (
            restaurants.find(
                (r) =>
                    r.external_id === externalOpenRestaurantId ||
                    r.id === externalOpenRestaurantId
            ) || null
        );
    }, [externalOpenRestaurantId, restaurants]);

    const activeMenuRestaurant = selectedRestaurant || externalOpened;

    const cuisines = useMemo(() => {
        const all = restaurants.flatMap((restaurant) => restaurant.cuisine || []);
        return ["All", ...Array.from(new Set(all)).sort()];
    }, [restaurants]);

    const filteredRestaurants = useMemo(() => {
        const q = search.trim().toLowerCase();
        const filtered = restaurants.filter((restaurant) => {
            const matchesSearch =
                !q ||
                restaurant.name.toLowerCase().includes(q) ||
                restaurant.description?.toLowerCase().includes(q) ||
                restaurant.cuisine?.some((item) => item.toLowerCase().includes(q));

            const matchesCuisine =
                selectedCuisine === "All" ||
                restaurant.cuisine?.includes(selectedCuisine);

            const matchesFav =
                !favoritesOnly ||
                favoriteRestaurantIds.includes(restaurant.external_id || restaurant.id);

            return matchesSearch && matchesCuisine && matchesFav;
        });

        return [...filtered].sort((a, b) => {
            if (sortBy === "price_asc") {
                return (Number(a.price_band) || 2) - (Number(b.price_band) || 2);
            }
            if (sortBy === "price_desc") {
                return (Number(b.price_band) || 2) - (Number(a.price_band) || 2);
            }
            return (Number(b.rating) || 0) - (Number(a.rating) || 0);
        });
    }, [
        restaurants,
        search,
        selectedCuisine,
        favoritesOnly,
        favoriteRestaurantIds,
        sortBy,
    ]);

    return (
        <section className="restaurant-section" id="restaurants">
            <div className="restaurant-heading">
                <div>
                    <span className="restaurant-eyebrow">
                        <Utensils size={14} /> EXPLORE {city.toUpperCase()}
                    </span>

                    <h2>
                        Popular restaurants
                        <span> near you.</span>
                    </h2>

                    <p>
                        Live kitchens from our Supabase catalog tailored to your
                        preferences.
                    </p>
                </div>

                <div className="restaurant-heading-actions">
                    <button
                        type="button"
                        className="restaurant-cart-button"
                        onClick={onOpenCart}
                    >
                        <ShoppingCart size={18} />
                        My Cart
                        <span className="cart-count-pill">{cartCount}</span>
                    </button>

                    <button
                        type="button"
                        className="restaurant-refresh"
                        onClick={() => setRefreshNonce((n) => n + 1)}
                        disabled={loading}
                        aria-label="Refresh restaurants"
                    >
                        <RefreshCw size={16} className={loading ? "spin" : ""} />
                        Refresh
                    </button>
                </div>
            </div>

            <div className="restaurant-filters">
                <div className="restaurant-search">
                    <Search size={18} />
                    <input
                        type="text"
                        placeholder="Search restaurants or cuisines..."
                        value={search}
                        onChange={(e) => onSearchChange(e.target.value)}
                    />
                    {search && (
                        <button
                            type="button"
                            className="clear-search-btn"
                            onClick={() => onSearchChange("")}
                            aria-label="Clear search"
                        >
                            Clear
                        </button>
                    )}
                </div>

                <select
                    value={selectedCuisine}
                    onChange={(e) => onCuisineChange(e.target.value)}
                    aria-label="Filter by cuisine"
                >
                    {cuisines.map((cuisine) => (
                        <option key={cuisine} value={cuisine}>
                            {cuisine === "All" ? "All Cuisines" : cuisine}
                        </option>
                    ))}
                </select>

                <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    aria-label="Sort restaurants"
                >
                    <option value="rating">Sort: Highest rated</option>
                    <option value="price_asc">Sort: Price low → high</option>
                    <option value="price_desc">Sort: Price high → low</option>
                </select>

                <button
                    type="button"
                    className={`open-filter ${openOnly ? "active" : ""}`}
                    onClick={() => setOpenOnly((prev) => !prev)}
                >
                    <span className="filter-dot" />
                    Open now
                </button>

                <button
                    type="button"
                    className={`open-filter fav-filter ${favoritesOnly ? "active" : ""}`}
                    onClick={() => setFavoritesOnly((prev) => !prev)}
                >
                    <Heart size={14} fill={favoritesOnly ? "currentColor" : "none"} />
                    Favorites
                </button>
            </div>

            {loading ? (
                <div className="restaurant-grid">
                    {Array.from({ length: 6 }).map((_, idx) => (
                        <div className="skeleton-restaurant-card" key={idx} />
                    ))}
                </div>
            ) : error ? (
                <div className="restaurant-state restaurant-error">
                    <AlertCircle size={36} className="empty-icon-coral" />
                    <h3>Unable to load restaurants</h3>
                    <p>{error}</p>
                    <button
                        type="button"
                        className="primary-button"
                        onClick={() => setRefreshNonce((n) => n + 1)}
                    >
                        Try again
                    </button>
                </div>
            ) : filteredRestaurants.length === 0 ? (
                <div className="restaurant-state">
                    <Utensils size={38} className="empty-icon-coral" />
                    <h3>No restaurants found</h3>
                    <p>Try clearing your search or choosing another filter.</p>
                    <button
                        type="button"
                        className="outline-button"
                        onClick={() => {
                            onSearchChange("");
                            onCuisineChange("All");
                            setOpenOnly(false);
                            setFavoritesOnly(false);
                        }}
                    >
                        Reset filters
                    </button>
                </div>
            ) : (
                <>
                    <div className="restaurant-results-count">
                        Showing <strong>{filteredRestaurants.length}</strong>{" "}
                        restaurants in <strong>{city}</strong>
                    </div>

                    <div className="restaurant-grid">
                        {filteredRestaurants.map((restaurant) => {
                            const favKey = restaurant.external_id || restaurant.id;
                            const isFav = favoriteRestaurantIds.includes(favKey);

                            return (
                                <article
                                    className="restaurant-card"
                                    key={restaurant.id}
                                    onClick={() => setSelectedRestaurant(restaurant)}
                                    role="button"
                                    tabIndex={0}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter" || e.key === " ") {
                                            e.preventDefault();
                                            setSelectedRestaurant(restaurant);
                                        }
                                    }}
                                >
                                    <div className="restaurant-card-visual">
                                        <div className="restaurant-image">
                                            <Image
                                                src={getRestaurantImage(
                                                    restaurant.name,
                                                    restaurant.cuisine,
                                                    restaurant.id
                                                )}
                                                alt={`${restaurant.name} cuisine`}
                                                fill
                                                sizes="(max-width: 680px) 100vw, (max-width: 960px) 50vw, 33vw"
                                                className="object-cover"
                                            />
                                        </div>
                                        <span
                                            className={`restaurant-status ${restaurant.is_open ? "is-open" : "is-closed"
                                                }`}
                                        >
                                            <span />
                                            {restaurant.is_open ? "Open" : "Closed"}
                                        </span>

                                        <span className="restaurant-price">
                                            {formatPriceBand(restaurant.price_band)}
                                        </span>

                                        <button
                                            type="button"
                                            className={`fav-heart-btn card-pos ${isFav ? "active" : ""}`}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                onToggleFavoriteRestaurant(favKey, restaurant.name);
                                            }}
                                            aria-label={
                                                isFav
                                                    ? `Remove ${restaurant.name} from favorites`
                                                    : `Save ${restaurant.name} to favorites`
                                            }
                                        >
                                            <Heart
                                                size={15}
                                                fill={isFav ? "currentColor" : "none"}
                                            />
                                        </button>
                                    </div>

                                    <div className="restaurant-card-content">
                                        <div className="restaurant-card-title">
                                            <h3>{restaurant.name}</h3>

                                            <span className="restaurant-rating">
                                                <Star size={13} fill="currentColor" />
                                                {restaurant.rating != null
                                                    ? Number(restaurant.rating).toFixed(1)
                                                    : "New"}
                                            </span>
                                        </div>

                                        <p className="restaurant-description">
                                            {restaurant.description ||
                                                "Freshly prepared signature dishes waiting for you."}
                                        </p>

                                        <div className="restaurant-meta">
                                            <span>
                                                <MapPin size={13} />
                                                {restaurant.city}
                                            </span>

                                            {restaurant.open_hours && (
                                                <span>
                                                    <Clock size={13} />
                                                    {restaurant.open_hours}
                                                </span>
                                            )}
                                        </div>

                                        <div className="restaurant-card-footer">
                                            <div className="restaurant-cuisines">
                                                {(restaurant.cuisine || []).map((item) => (
                                                    <span key={item}>{item}</span>
                                                ))}
                                            </div>
                                            <span className="view-menu-link">
                                                Menu <ArrowUpRight size={14} />
                                            </span>
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                </>
            )}

            {activeMenuRestaurant && (
                <RestaurantMenu
                    restaurant={activeMenuRestaurant}
                    accessToken={accessToken}
                    cartItems={cartItems}
                    cartRestaurant={cartRestaurant}
                    cartCount={cartCount}
                    favoriteDishIds={favoriteDishIds}
                    onToggleFavoriteDish={onToggleFavoriteDish}
                    onUpdateCartQuantity={onUpdateCartQuantity}
                    onClearCartAndAdd={onClearCartAndAdd}
                    onClose={() => {
                        setSelectedRestaurant(null);
                        onClearExternalOpenRestaurant?.();
                    }}
                    onCartUpdated={onCartUpdated}
                    onOpenCart={onOpenCart}
                    onToast={onToast}
                />
            )}
        </section>
    );
}
