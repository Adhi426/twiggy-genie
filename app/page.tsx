"use client";

import Image from "next/image";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { motion, useScroll, useSpring } from "framer-motion";
import {
  ArrowRight,
  Bot,
  ChefHat,
  Clock,
  Coffee,
  Cookie,
  Flame,
  HeartPulse,
  Leaf,
  LogIn,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  Package,
  Pizza,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Sun,
  Truck,
  User,
  Users,
  Utensils,
  UtensilsCrossed,
  Wallet,
  X,
} from "lucide-react";
import FoodScene from "./components/FoodScene";
import RestaurantSection from "./components/RestaurantSection";
import PopularDishesSection from "./components/PopularDishesSection";
import SmartSuggestionsBanner from "./components/SmartSuggestionsBanner";
import ToastContainer, { type ToastMessage } from "./components/ToastContainer";
import type { CartData, Dish, SupportedCity, UserProfile } from "./lib/types";

const FoodGallery3D = dynamic(() => import("./components/FoodGallery3D"), {
  ssr: false,
  loading: () => <div className="gallery3d-loading" style={{ minHeight: 420 }} />,
});
const CartDrawer = dynamic(() => import("./components/CartDrawer"), {
  ssr: false,
});
const CheckoutModal = dynamic(() => import("./components/CheckoutModal"), {
  ssr: false,
});
const OrdersDrawer = dynamic(() => import("./components/OrdersDrawer"), {
  ssr: false,
});
const ProfileModal = dynamic(() => import("./components/ProfileModal"), {
  ssr: false,
});
const AuthModal = dynamic(() => import("./components/AuthModal"), {
  ssr: false,
});
const GroupOrderModal = dynamic(() => import("./components/GroupOrderModal"), {
  ssr: false,
});
const ChatWidget = dynamic(() => import("./components/ChatWidget"), {
  ssr: false,
});

const TOKEN_STORAGE_KEY = "twiggy_genie_access_token_v1";
const THEME_STORAGE_KEY = "twiggy_genie_theme_v1";
const FAV_REST_KEY = "twiggy_genie_fav_restaurants_v1";
const FAV_DISH_KEY = "twiggy_genie_fav_dishes_v1";

const themeListeners = new Set<() => void>();
function subscribeTheme(callback: () => void) {
  themeListeners.add(callback);
  return () => {
    themeListeners.delete(callback);
  };
}
function getThemeSnapshot(): "light" | "dark" {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}
function getServerThemeSnapshot(): "light" | "dark" {
  return "light";
}

function readStringArray(key: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(key) || "[]");
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

const DEFAULT_PROFILE: UserProfile = {
  full_name: "",
  email: "",
  phone: "",
  address: "",
  city: "Bengaluru",
  diet: "veg",
  allergens: [],
  budget: 500,
};

const FEATURED_CATEGORIES = [
  {
    name: "South Indian",
    cuisine: "South Indian",
    query: "",
    icon: Utensils,
    image:
      "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=600&q=80",
  },
  {
    name: "North Indian",
    cuisine: "North Indian",
    query: "",
    icon: Flame,
    image:
      "https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=600&q=80",
  },
  {
    name: "Chinese",
    cuisine: "Chinese",
    query: "",
    icon: UtensilsCrossed,
    image:
      "https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=600&q=80",
  },
  {
    name: "Italian",
    cuisine: "All",
    query: "Pizza",
    icon: Pizza,
    image:
      "https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=600&q=80",
  },
  {
    name: "Fast Food",
    cuisine: "Street Food",
    query: "",
    icon: ChefHat,
    image:
      "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=600&q=80",
  },
  {
    name: "Desserts",
    cuisine: "Desserts",
    query: "",
    icon: Cookie,
    image:
      "https://images.unsplash.com/photo-1606313564200-e75d5e30476c?auto=format&fit=crop&w=600&q=80",
  },
  {
    name: "Beverages",
    cuisine: "All",
    query: "",
    icon: Coffee,
    image:
      "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=600&q=80",
  },
  {
    name: "Healthy Food",
    cuisine: "Healthy",
    query: "",
    icon: HeartPulse,
    image:
      "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80",
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    number: "01",
    title: "Discover restaurants",
    desc: "Browse top-rated kitchens across Bengaluru, Mumbai, Delhi, Hyderabad, Chennai and Pune.",
    icon: Store,
  },
  {
    number: "02",
    title: "Explore dishes",
    desc: "View dish-specific photography, spice levels, prep times and allergen tags before picking.",
    icon: Utensils,
  },
  {
    number: "03",
    title: "Chat with AI",
    desc: "Ask Twiggy Genie in natural language for Jain, veg, allergen-safe or budget-friendly picks.",
    icon: Bot,
  },
  {
    number: "04",
    title: "Add to cart",
    desc: "Customize quantities and persist your bag across refreshes with live count synchronization.",
    icon: ShoppingBag,
  },
  {
    number: "05",
    title: "Place your order",
    desc: "Review a live order preview with delivery fee and ETA, then confirm explicitly to place.",
    icon: ShieldCheck,
  },
  {
    number: "06",
    title: "Track your delivery",
    desc: "Monitor real backend order status in My Orders and cancel anytime while still in PLACED state.",
    icon: Truck,
  },
];

const WHY_FEATURES = [
  {
    icon: Bot,
    title: "AI-powered ordering",
    desc: "Built on Google Gemini and Model Context Protocol (MCP) tools to act on real data.",
    tone: "orange",
  },
  {
    icon: Sparkles,
    title: "Personalized recommendations",
    desc: "Smart suggestions tuned to your city, meal budget and favorite cuisines.",
    tone: "cream",
  },
  {
    icon: Leaf,
    title: "Dietary preference awareness",
    desc: "Server-enforced filtering for Vegetarian, Jain, Eggetarian and Non-Veg profiles.",
    tone: "green",
  },
  {
    icon: ShieldCheck,
    title: "Allergen awareness",
    desc: "Automatically hides unsafe dishes and flags allergens on every menu card.",
    tone: "orange",
  },
  {
    icon: Search,
    title: "Smart restaurant discovery",
    desc: "Search 120 restaurants and 3,000 dishes by cuisine, availability and price range.",
    tone: "cream",
  },
  {
    icon: Clock,
    title: "Convenient ordering",
    desc: "Two-step confirmation previews, high-value safety checks and instant tracking.",
    tone: "green",
  },
];

export default function Home() {
  const [token, setToken] = useState("");
  const [tokenLoading, setTokenLoading] = useState(true);
  const [authError, setAuthError] = useState("");
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [heroSearch, setHeroSearch] = useState("");
  const [restaurantSearch, setRestaurantSearch] = useState("");
  const [restaurantCuisine, setRestaurantCuisine] = useState("All");

  // Shared live cart state synced across navbar, restaurants, menu, and AI chat
  const [cartOpen, setCartOpen] = useState(false);
  const [cart, setCart] = useState<CartData>({
    restaurant: null,
    items: [],
    item_count: 0,
    total: 0,
  });
  const [cartLoading, setCartLoading] = useState(false);
  const [cartError, setCartError] = useState("");

  // Checkout, Orders, Profile, AI Chat overlays
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [trackedOrderId, setTrackedOrderId] = useState<string | null>(null);
  const [ordersRefreshKey, setOrdersRefreshKey] = useState(0);
  const [profileOpen, setProfileOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [groupOrderOpen, setGroupOrderOpen] = useState(false);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMounted, setChatMounted] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [externalOpenRestaurantId, setExternalOpenRestaurantId] = useState<string | null>(null);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const theme = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerThemeSnapshot
  );

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });

  const toggleTheme = useCallback(() => {
    const current = getThemeSnapshot();
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {}
    themeListeners.forEach((listener) => listener());
  }, []);

  // Lock background page scroll while any modal or drawer is open for smooth contained scrolling
  const anyOverlayOpen =
    cartOpen ||
    checkoutOpen ||
    ordersOpen ||
    profileOpen ||
    authModalOpen ||
    groupOrderOpen;

  useEffect(() => {
    if (!anyOverlayOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [anyOverlayOpen]);
  const [favoriteRestaurantIds, setFavoriteRestaurantIds] = useState<string[]>(() =>
    readStringArray(FAV_REST_KEY)
  );
  const [favoriteDishIds, setFavoriteDishIds] = useState<string[]>(() =>
    readStringArray(FAV_DISH_KEY)
  );

  const addToast = useCallback(
    (type: "success" | "error" | "info", text: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3400);
    },
    []
  );

  function toggleFavoriteRestaurant(id: string, name: string) {
    setFavoriteRestaurantIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        window.localStorage.setItem(FAV_REST_KEY, JSON.stringify(next));
      } catch {}
      addToast("info", exists ? `Removed ${name} from favorites` : `Saved ${name} to favorites`);
      return next;
    });
  }

  function toggleFavoriteDish(id: string, name: string) {
    setFavoriteDishIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        window.localStorage.setItem(FAV_DISH_KEY, JSON.stringify(next));
      } catch {}
      addToast("info", exists ? `Removed ${name} from favorites` : `Saved ${name} to favorites`);
      return next;
    });
  }

  const fetchCart = useCallback(async (activeToken: string) => {
    if (!activeToken) return;
    setCartLoading(true);
    setCartError("");
    try {
      const response = await fetch("/api/cart", {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      const data = await response.json();
      if (!response.ok || data.success !== true) {
        throw new Error(data.message || "Unable to load cart.");
      }
      setCart({
        cart_id: data.cart_id,
        restaurant: data.restaurant ?? null,
        multiple_restaurants: Boolean(data.multiple_restaurants),
        items: Array.isArray(data.items) ? data.items : [],
        item_count: Number(data.item_count) || 0,
        total: Number(data.total) || 0,
      });
    } catch (err) {
      setCartError(
        err instanceof Error ? err.message : "Unable to load cart."
      );
    } finally {
      setCartLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function initializeSession() {
      try {
        // Attempt to reuse a valid persisted session token so cart & orders persist across reloads.
        const stored =
          typeof window !== "undefined"
            ? window.localStorage.getItem(TOKEN_STORAGE_KEY)
            : null;

        if (stored) {
          const meRes = await fetch("/api/auth/me", {
            headers: { Authorization: `Bearer ${stored}` },
          });
          if (meRes.ok) {
            const meData = await meRes.json();
            if (meData.success && meData.profile) {
              if (cancelled) return;
              setToken(stored);
              setProfile((prev) => ({
                ...prev,
                user_id: meData.user_id,
                city: (meData.profile.city as SupportedCity) || prev.city,
                diet: meData.profile.diet || prev.diet,
                allergens: Array.isArray(meData.profile.allergens)
                  ? meData.profile.allergens
                  : [],
                budget: Number(meData.profile.budget) || 500,
              }));
              setTokenLoading(false);
              void fetchCart(stored);
              return;
            }
          }
          window.localStorage.removeItem(TOKEN_STORAGE_KEY);
        }

        const response = await fetch("/api/eval/token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            profile: {
              diet: "veg",
              allergens: [],
              city: "Bengaluru",
              budget: 500,
            },
          }),
        });

        const data = await response.json();

        if (!response.ok || !data.access_token) {
          throw new Error(data.message || "Unable to initialize Twiggy Genie.");
        }

        if (cancelled) return;
        window.localStorage.setItem(TOKEN_STORAGE_KEY, data.access_token);
        setToken(data.access_token);
        void fetchCart(data.access_token);
        setProfile((prev) => ({
          ...prev,
          city: data.profile?.city || "Bengaluru",
          diet: data.profile?.diet || "veg",
          allergens: data.profile?.allergens || [],
          budget: Number(data.profile?.budget) || 500,
        }));
      } catch (err) {
        if (!cancelled) {
          setAuthError(
            err instanceof Error ? err.message : "Authentication failed."
          );
        }
      } finally {
        if (!cancelled) setTokenLoading(false);
      }
    }

    initializeSession();

    return () => {
      cancelled = true;
    };
  }, [fetchCart]);

  const handleCartUpdated = useCallback(() => {
    if (token) fetchCart(token);
  }, [token, fetchCart]);

  async function handleUpdateQuantity(dishId: string, quantity: number) {
    const response = await fetch("/api/cart", {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ dish_id: dishId, quantity }),
    });
    const data = await response.json();
    if (!response.ok || data.success !== true) {
      throw new Error(data.message || "Unable to update quantity.");
    }
    setCart({
      cart_id: data.cart_id,
      restaurant: data.restaurant ?? null,
      multiple_restaurants: Boolean(data.multiple_restaurants),
      items: Array.isArray(data.items) ? data.items : [],
      item_count: Number(data.item_count) || 0,
      total: Number(data.total) || 0,
    });
  }

  async function handleRemoveItem(dishId: string) {
    const response = await fetch(
      `/api/cart?dish_id=${encodeURIComponent(dishId)}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    const data = await response.json();
    if (!response.ok || data.success !== true) {
      throw new Error(data.message || "Unable to remove item.");
    }
    setCart({
      cart_id: data.cart_id,
      restaurant: data.restaurant ?? null,
      multiple_restaurants: Boolean(data.multiple_restaurants),
      items: Array.isArray(data.items) ? data.items : [],
      item_count: Number(data.item_count) || 0,
      total: Number(data.total) || 0,
    });
  }

  async function handleClearCart() {
    const response = await fetch("/api/cart?clear=true", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await response.json();
    if (!response.ok || data.success !== true) {
      throw new Error(data.message || "Unable to clear cart.");
    }
    setCart({
      restaurant: null,
      items: [],
      item_count: 0,
      total: 0,
    });
  }

  function openChat(prompt?: string) {
    setChatMounted(true);
    setChatOpen(true);
    setMobileMenuOpen(false);
    if (prompt) setChatInput(prompt);
  }

  function scrollToRestaurants(query = "", cuisine = "All") {
    setRestaurantSearch(query);
    setRestaurantCuisine(cuisine);
    document
      .getElementById("restaurants")
      ?.scrollIntoView({ behavior: "smooth" });
  }

  function handleHeroSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    scrollToRestaurants(heroSearch.trim(), "All");
  }

  async function handleClearCartAndAdd(dish: Dish, quantity: number) {
    await fetch("/api/cart?clear=true", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    const res = await fetch("/api/cart", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        dish_id: dish.external_id || dish.id,
        quantity,
      }),
    });
    const data = await res.json();
    if (!res.ok || data.success !== true) {
      throw new Error(data.message || "Unable to add dish.");
    }
    addToast("success", `Switched cart & added ${quantity}× ${dish.name}`);
    await fetchCart(token);
  }

  async function handleChatQuickAddDish(dishId: string, dishName: string) {
    const res = await fetch("/api/cart", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ dish_id: dishId, quantity: 1 }),
    });
    const data = await res.json();
    if (!res.ok || data.success !== true) {
      addToast("error", data.message || "Unable to add dish.");
      return;
    }
    addToast("success", `Added ${dishName} to cart`);
    await fetchCart(token);
  }

  function handleProfileSaved(updatedProfile: UserProfile, newToken: string) {
    setProfile(updatedProfile);
    if (newToken) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, newToken);
      setToken(newToken);
    }
    addToast("success", "Preferences saved successfully!");
  }

  function handleAuthenticated(newToken: string, updatedProfile: UserProfile) {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, newToken);
    setToken(newToken);
    setProfile(updatedProfile);
    setIsSignedIn(true);
    setAuthModalOpen(false);
    void fetchCart(newToken);
    setOrdersRefreshKey((k) => k + 1);
    const label =
      updatedProfile.full_name ||
      updatedProfile.phone ||
      updatedProfile.email ||
      "User";
    addToast("success", `Welcome, ${label}!`);
  }

  async function handleSignOut() {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    setIsSignedIn(false);
    setProfile(DEFAULT_PROFILE);
    setCart({ restaurant: null, items: [], item_count: 0, total: 0 });
    try {
      const response = await fetch("/api/eval/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profile: {
            diet: "veg",
            allergens: [],
            city: "Bengaluru",
            budget: 500,
          },
        }),
      });
      const data = await response.json();
      if (response.ok && data.access_token) {
        window.localStorage.setItem(TOKEN_STORAGE_KEY, data.access_token);
        setToken(data.access_token);
        void fetchCart(data.access_token);
      }
    } catch {}
    addToast("info", "Signed out. Switched back to guest mode.");
  }

  return (
    <main className="site-shell" id="home">
      {/* SCROLL PROGRESS INDICATOR */}
      <motion.div
        className="scroll-progress-bar"
        style={{ scaleX: smoothProgress }}
        aria-hidden="true"
      />

      {/* NAVIGATION */}
      <header className="navbar">
        <a href="#home" className="brand">
          <span className="brand-icon">
            <Utensils size={20} />
          </span>
          <span>
            twiggy<span className="brand-highlight">genie.</span>
            <small>AI FOOD PLATFORM</small>
          </span>
        </a>

        <nav className="nav-links" aria-label="Primary navigation">
          <a href="#home">Home</a>
          <a href="#restaurants">Explore Restaurants</a>
          <a href="#how-it-works">How It Works</a>
          <a href="#about">About</a>
        </nav>

        <div className="nav-actions">
          <button
            type="button"
            className="theme-toggle-btn desktop-tablet-only"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            title="Toggle light / dark mode"
          >
            <Sun size={17} className="theme-icon-sun" />
            <Moon size={17} className="theme-icon-moon" />
          </button>

          <button
            type="button"
            className="nav-icon-btn desktop-tablet-only"
            onClick={() => setGroupOrderOpen(true)}
            aria-label="Start group order"
            title="Group Order"
          >
            <Users size={17} />
            <span className="nav-btn-label">Group</span>
          </button>

          <button
            type="button"
            className="nav-icon-btn desktop-tablet-only"
            onClick={() => {
              setTrackedOrderId(null);
              setOrdersOpen(true);
            }}
            aria-label="My orders"
            title="My Orders"
          >
            <Package size={18} />
            <span className="nav-btn-label">My Orders</span>
          </button>

          {isSignedIn ? (
            <button
              type="button"
              className="nav-icon-btn nav-signout-btn desktop-tablet-only"
              onClick={handleSignOut}
              aria-label="Sign out"
              title="Sign Out"
            >
              <LogOut size={16} />
              <span className="nav-btn-label">
                {profile.full_name
                  ? profile.full_name.split(" ")[0]
                  : profile.phone
                    ? profile.phone.slice(-4)
                    : "Sign Out"}
              </span>
            </button>
          ) : (
            <button
              type="button"
              className="nav-icon-btn desktop-tablet-only"
              onClick={() => setAuthModalOpen(true)}
              aria-label="Sign in or create account"
              title="Account Sign In"
            >
              <LogIn size={17} />
              <span className="nav-btn-label">Sign In</span>
            </button>
          )}

          <button
            type="button"
            className="nav-icon-btn desktop-tablet-only"
            onClick={() => setProfileOpen(true)}
            aria-label="Profile and preferences"
            title="Profile"
          >
            <User size={18} />
            <span className="nav-btn-label">{profile.city}</span>
          </button>

          <button
            type="button"
            className="nav-cart-btn"
            onClick={() => {
              setCartOpen(true);
              if (token) fetchCart(token);
            }}
            aria-label={`Open cart with ${cart.item_count} items`}
          >
            <ShoppingBag size={18} />
            <span className="nav-cart-badge" key={cart.item_count}>
              {cart.item_count}
            </span>
          </button>

          <button
            type="button"
            className="nav-cta"
            onClick={() => openChat()}
          >
            <Sparkles size={15} />
            <span>Ask Genie</span>
          </button>

          <button
            type="button"
            className="mobile-menu-toggle"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </header>

      {/* MOBILE DRAWER NAV */}
      {mobileMenuOpen && (
        <div className="mobile-nav-drawer">
          <a href="#home" onClick={() => setMobileMenuOpen(false)}>
            Home
          </a>
          <a href="#restaurants" onClick={() => setMobileMenuOpen(false)}>
            Explore Restaurants
          </a>
          <a href="#showcase-3d" onClick={() => setMobileMenuOpen(false)}>
            3D Menu Studio
          </a>
          <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)}>
            How It Works
          </a>
          <a href="#about" onClick={() => setMobileMenuOpen(false)}>
            About
          </a>
          <button
            type="button"
            onClick={() => {
              toggleTheme();
              setMobileMenuOpen(false);
            }}
          >
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}{" "}
            {theme === "dark" ? "Light Mode" : "Dark Mode"}
          </button>
          {isSignedIn ? (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                void handleSignOut();
              }}
            >
              <LogOut size={16} /> Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setAuthModalOpen(true);
              }}
            >
              <LogIn size={16} /> Sign In
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setGroupOrderOpen(true);
            }}
          >
            <Users size={16} /> Group Order
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setOrdersOpen(true);
            }}
          >
            <Package size={16} /> My Orders
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setProfileOpen(true);
            }}
          >
            <User size={16} /> Profile ({profile.city} · {profile.diet})
          </button>
          <button type="button" onClick={() => openChat()}>
            <MessageCircle size={16} /> Talk to Twiggy Genie
          </button>
        </div>
      )}

      {authError && (
        <div className="global-auth-banner">
          <span>{authError}</span>
          <button type="button" onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      )}

      {/* HERO SECTION */}
      <section className="hero-section">
        <motion.div
          className="hero-content"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55 }}
        >
          <div className="eyebrow">
            <Sparkles size={14} />
            <span>POWERED BY GEMINI AI &amp; MCP TOOLS</span>
          </div>

          <h1>
            Cravings Meet
            <br />
            <span>Intelligence.</span>
          </h1>

          <p className="hero-description">
            Discover amazing food, explore restaurants and order your favourites
            with your personal AI food assistant — tailored to your diet,
            allergens and budget.
          </p>

          <form className="hero-search-bar" onSubmit={handleHeroSearchSubmit}>
            <Search size={19} />
            <input
              type="text"
              placeholder={`Search restaurants or dishes in ${profile.city}...`}
              value={heroSearch}
              onChange={(e) => setHeroSearch(e.target.value)}
            />
            <button type="submit" className="hero-search-submit">
              Search
            </button>
          </form>

          <div className="hero-actions">
            <button
              type="button"
              className="primary-button"
              onClick={() => scrollToRestaurants("", "All")}
            >
              Explore Food <ArrowRight size={18} />
            </button>

            <button
              type="button"
              className="outline-button hero-genie-btn"
              onClick={() => openChat("Find me the best rated restaurants near me.")}
            >
              <MessageCircle size={17} /> Talk to Twiggy Genie
            </button>
          </div>

          <div className="hero-stats-row">
            <div>
              <strong>120+</strong>
              <span>Partner Kitchens</span>
            </div>
            <div>
              <strong>3,000+</strong>
              <span>Curated Dishes</span>
            </div>
            <div>
              <strong>6 Cities</strong>
              <span>Live Delivery Catalog</span>
            </div>
          </div>
        </motion.div>

        <motion.div
          className="hero-visual"
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.65, delay: 0.1 }}
        >
          <FoodScene theme={theme} />

          <div className="floating-food-card card-top-left">
            <Image
              src="https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=160&q=80"
              alt="Masala Dosa"
              width={42}
              height={42}
              className="floating-thumb-img"
            />
            <div>
              <strong>Masala Dosa</strong>
              <small>⭐ 4.8 · South Indian</small>
            </div>
          </div>

          <div className="floating-food-card card-bottom-left">
            <div className="float-icon-pill green">
              <Leaf size={15} />
            </div>
            <div>
              <strong>{profile.diet.toUpperCase()} Safe</strong>
              <small>
                {profile.allergens.length > 0
                  ? `${profile.allergens.length} allergens excluded`
                  : "Smart allergen guard on"}
              </small>
            </div>
          </div>
        </motion.div>
      </section>

      {/* SMART TIME & WEATHER SUGGESTIONS */}
      {token && (
        <SmartSuggestionsBanner
          accessToken={token}
          onQuickAdd={async (dish) => {
            await handleChatQuickAddDish(dish.external_id || dish.id, dish.name);
          }}
        />
      )}

      {/* FEATURED CATEGORIES */}
      <section className="categories-section" id="categories">
        <div className="section-heading left-aligned compact">
          <span className="section-kicker">CURATED CRAVINGS</span>
          <h2>
            What are you <span>in the mood for?</span>
          </h2>
        </div>

        <div className="categories-grid">
          {FEATURED_CATEGORIES.map((category) => {
            const Icon = category.icon;
            return (
              <button
                key={category.name}
                type="button"
                className="category-card"
                onClick={() =>
                  scrollToRestaurants(category.query, category.cuisine)
                }
              >
                <div className="category-photo">
                  <Image
                    src={category.image}
                    alt={category.name}
                    fill
                    sizes="(max-width: 680px) 50vw, (max-width: 1180px) 25vw, 12vw"
                    className="object-cover"
                  />
                  <div className="category-photo-overlay" />
                  <span className="category-icon-badge">
                    <Icon size={15} />
                  </span>
                </div>
                <strong>{category.name}</strong>
              </button>
            );
          })}
        </div>
      </section>

      {/* INTERACTIVE 3D FOOD GALLERY */}
      <FoodGallery3D
        onExploreDish={(query) => {
          const isCuisine = [
            "South Indian",
            "North Indian",
            "Biryani",
            "Chinese",
            "Desserts",
            "Healthy",
            "Street Food",
            "Seafood",
          ].includes(query);
          scrollToRestaurants(isCuisine ? "" : query, isCuisine ? query : "All");
        }}
        onAskGenie={(prompt) => openChat(prompt)}
      />

      {/* POPULAR RESTAURANTS FROM SUPABASE */}
      {token && (
        <RestaurantSection
          accessToken={token}
          city={profile.city}
          cartCount={cart.item_count}
          cartItems={cart.items}
          cartRestaurant={cart.restaurant}
          search={restaurantSearch}
          onSearchChange={setRestaurantSearch}
          selectedCuisine={restaurantCuisine}
          onCuisineChange={setRestaurantCuisine}
          favoriteRestaurantIds={favoriteRestaurantIds}
          favoriteDishIds={favoriteDishIds}
          onToggleFavoriteRestaurant={toggleFavoriteRestaurant}
          onToggleFavoriteDish={toggleFavoriteDish}
          onUpdateCartQuantity={handleUpdateQuantity}
          onClearCartAndAdd={handleClearCartAndAdd}
          externalOpenRestaurantId={externalOpenRestaurantId}
          onClearExternalOpenRestaurant={() => setExternalOpenRestaurantId(null)}
          onCartUpdated={handleCartUpdated}
          onOpenCart={() => {
            setCartOpen(true);
            fetchCart(token);
          }}
          onToast={addToast}
        />
      )}

      {/* POPULAR DISHES FROM SUPABASE */}
      {token && (
        <PopularDishesSection
          accessToken={token}
          city={profile.city}
          cartCount={cart.item_count}
          cartRestaurant={cart.restaurant}
          favoriteDishIds={favoriteDishIds}
          onToggleFavoriteDish={toggleFavoriteDish}
          onClearCartAndAdd={handleClearCartAndAdd}
          onCartUpdated={handleCartUpdated}
          onToast={addToast}
        />
      )}

      {/* HOW IT WORKS */}
      <section className="how-section" id="how-it-works">
        <div className="section-heading">
          <span className="section-kicker">EFFORTLESS ORDERING</span>
          <h2>
            From craving to doorstep in <span>6 simple steps.</span>
          </h2>
        </div>

        <div className="steps-grid">
          {HOW_IT_WORKS_STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <article className="step-card" key={step.number}>
                <div className="step-top">
                  <span className="step-icon">
                    <Icon size={22} />
                  </span>
                  <span className="step-number">{step.number}</span>
                </div>
                <h3>{step.title}</h3>
                <p>{step.desc}</p>
              </article>
            );
          })}
        </div>
      </section>

      {/* WHY TWIGGY GENIE */}
      <section className="features-section" id="about">
        <div className="section-heading">
          <span className="section-kicker">WHY TWIGGY GENIE?</span>
          <h2>
            Smarter than a menu.
            <br />
            <span>Built around your taste.</span>
          </h2>
        </div>

        <div className="why-grid">
          {WHY_FEATURES.map((item) => {
            const Icon = item.icon;
            return (
              <article className={`why-card tone-${item.tone}`} key={item.title}>
                <div className="why-icon">
                  <Icon size={24} />
                </div>
                <h3>{item.title}</h3>
                <p>{item.desc}</p>
              </article>
            );
          })}
        </div>
      </section>

      {/* BOTTOM CTA */}
      <section className="cta-banner-section">
        <div className="cta-banner-card">
          <div>
            <span className="cta-kicker">
              <Wallet size={14} /> PERSONALIZED FOR {profile.city.toUpperCase()}
            </span>
            <h2>
              Hungry right now? <span>Just ask Twiggy Genie.</span>
            </h2>
            <p>
              Tell our Gemini-powered assistant your budget, craving or diet —
              it will search verified restaurants and build your cart live.
            </p>
          </div>
          <div className="cta-banner-actions">
            <button
              type="button"
              className="primary-button"
              onClick={() => openChat("Recommend a great veg meal under ₹300.")}
            >
              Start chatting <ArrowRight size={17} />
            </button>
            <button
              type="button"
              className="outline-button light"
              onClick={() => setProfileOpen(true)}
            >
              Set preferences
            </button>
          </div>
        </div>
      </section>

      {/* PROFESSIONAL FOOTER */}
      <footer className="site-footer">
        <div className="footer-grid">
          <div className="footer-brand-col">
            <a href="#home" className="brand footer-brand">
              <span className="brand-icon">
                <Utensils size={19} />
              </span>
              <span>
                twiggy<span className="brand-highlight">genie.</span>
              </span>
            </a>
            <p>
              AI-powered food discovery &amp; ordering built with Next.js,
              Supabase, Google Gemini, Model Context Protocol (MCP) and
              interactive 3D web graphics.
            </p>
            <span className="footer-status">
              <span className="online-dot" /> Live AI Assistant Active
            </span>
          </div>

          <div>
            <h4>Explore</h4>
            <a href="#home">Home</a>
            <a href="#showcase-3d">3D Menu Studio</a>
            <a href="#restaurants">Restaurants</a>
            <a href="#popular-dishes">Popular Dishes</a>
          </div>

          <div>
            <h4>Account</h4>
            <button type="button" onClick={() => setCartOpen(true)}>
              My Cart ({cart.item_count})
            </button>
            <button type="button" onClick={() => setOrdersOpen(true)}>
              My Orders &amp; Tracking
            </button>
            <button type="button" onClick={() => setProfileOpen(true)}>
              Dietary Profile
            </button>
            <button type="button" onClick={() => openChat()}>
              Ask Twiggy Genie
            </button>
          </div>

          <div>
            <h4>Serving Cities</h4>
            <span>Bengaluru · Mumbai</span>
            <span>Delhi · Hyderabad</span>
            <span>Chennai · Pune</span>
          </div>
        </div>

        <div className="footer-bottom">
          <span>© 2026 Twiggy Genie. All rights reserved.</span>
          <span>Powered by Google Gemini · MCP · Supabase</span>
        </div>
      </footer>

      {/* CART DRAWER */}
      {cartOpen && (
        <CartDrawer
          open={cartOpen}
          cart={cart}
          loading={cartLoading}
          error={cartError}
          onClose={() => setCartOpen(false)}
          onRetry={() => fetchCart(token)}
          onUpdateQuantity={handleUpdateQuantity}
          onRemoveItem={handleRemoveItem}
          onClearCart={handleClearCart}
          onProceedToCheckout={() => {
            setCartOpen(false);
            setCheckoutOpen(true);
          }}
        />
      )}

      {/* CHECKOUT MODAL */}
      {checkoutOpen && (
        <CheckoutModal
          open={checkoutOpen}
          accessToken={token}
          onClose={() => setCheckoutOpen(false)}
          onOrderPlaced={(order) => {
            setTrackedOrderId(order.id);
            setOrdersRefreshKey((k) => k + 1);
            fetchCart(token);
          }}
          onTrackOrder={(orderId) => {
            setCheckoutOpen(false);
            setTrackedOrderId(orderId);
            setOrdersRefreshKey((k) => k + 1);
            setOrdersOpen(true);
          }}
        />
      )}

      {/* MY ORDERS & TRACKING DRAWER */}
      {ordersOpen && (
        <OrdersDrawer
          open={ordersOpen}
          accessToken={token}
          userId={profile.user_id}
          initialOrderId={trackedOrderId}
          refreshKey={ordersRefreshKey}
          onClose={() => setOrdersOpen(false)}
          onReorderCompleted={() => {
            setOrdersOpen(false);
            setCartOpen(true);
            void fetchCart(token);
          }}
          onToast={addToast}
        />
      )}

      {/* USER PROFILE & PREFERENCES MODAL */}
      {profileOpen && (
        <ProfileModal
          open={profileOpen}
          accessToken={token}
          currentProfile={profile}
          onClose={() => setProfileOpen(false)}
          onProfileSaved={handleProfileSaved}
        />
      )}

      {/* GROUP ORDER MODAL */}
      {groupOrderOpen && (
        <GroupOrderModal
          open={groupOrderOpen}
          accessToken={token}
          hostName={profile.full_name || "Host"}
          city={profile.city}
          restaurantExternalId={cart.restaurant?.external_id}
          onClose={() => setGroupOrderOpen(false)}
          onImportedToCart={() => {
            void fetchCart(token);
            setCartOpen(true);
          }}
          onToast={addToast}
        />
      )}

      {/* SUPABASE AUTH SIGN IN / SIGN UP MODAL */}
      {authModalOpen && (
        <AuthModal
          open={authModalOpen}
          defaultCity={profile.city}
          onClose={() => setAuthModalOpen(false)}
          onAuthenticated={handleAuthenticated}
        />
      )}

      {/* AI FOOD ASSISTANT */}
      {chatMounted ? (
        <ChatWidget
          open={chatOpen}
          token={token}
          tokenLoading={tokenLoading}
          city={profile.city}
          diet={profile.diet}
          cartCount={cart.item_count}
          input={chatInput}
          onInputChange={setChatInput}
          onOpen={() => openChat()}
          onClose={() => setChatOpen(false)}
          onOpenCart={() => {
            setCartOpen(true);
            if (token) void fetchCart(token);
          }}
          onOpenRestaurant={(externalId) => {
            setExternalOpenRestaurantId(externalId);
            document
              .getElementById("restaurants")
              ?.scrollIntoView({ behavior: "smooth" });
          }}
          onQuickAddDish={handleChatQuickAddDish}
          onOpenCheckout={() => setCheckoutOpen(true)}
          onAssistantActionCompleted={() => {
            if (token) {
              fetchCart(token);
              setOrdersRefreshKey((k) => k + 1);
            }
          }}
          onToast={addToast}
        />
      ) : (
        <button
          type="button"
          className="floating-chat"
          onClick={() => openChat()}
          aria-label="Open Twiggy Genie AI food assistant"
        >
          <Sparkles size={19} />
          <span className="floating-chat-label">Ask Genie</span>
        </button>
      )}

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </main>
  );
}
