export type DietType = "veg" | "jain" | "eggetarian" | "nonveg";

export type SupportedCity =
    | "Bengaluru"
    | "Mumbai"
    | "Delhi"
    | "Hyderabad"
    | "Chennai"
    | "Pune";

export const SUPPORTED_CITIES: SupportedCity[] = [
    "Bengaluru",
    "Mumbai",
    "Delhi",
    "Hyderabad",
    "Chennai",
    "Pune",
];

export interface UserProfile {
    user_id?: string;
    full_name: string;
    email: string;
    phone: string;
    address: string;
    city: SupportedCity;
    diet: DietType;
    allergens: string[];
    budget: number;
    updated_at?: string | null;
}

export interface Restaurant {
    id: string;
    external_id: string;
    name: string;
    description: string | null;
    cuisine: string[] | null;
    city: string;
    address: string | null;
    rating: number | null;
    is_open: boolean;
    open_hours: string | null;
    price_band: string | number | null;
}

export interface Dish {
    id: string;
    external_id: string;
    restaurant_id?: string;
    name: string;
    description: string | null;
    price: number;
    diet_type: string;
    is_vegetarian: boolean;
    jain_friendly: boolean;
    spice_level: string | number | null;
    allergens: string[] | null;
    prep_time: number | null;
    rating: number | null;
    available: boolean;
    restaurant?: {
        id: string;
        external_id: string;
        name: string;
        city: string;
        is_open: boolean;
        cuisine?: string[] | null;
    };
}

export interface CartRestaurant {
    id: string;
    external_id: string;
    name: string;
    city: string;
    is_open: boolean;
}

export interface CartItem {
    dish_id: string;
    database_dish_id?: string;
    name: string;
    diet_type?: string;
    price: number;
    quantity: number;
    subtotal: number;
}

export interface CartData {
    cart_id?: string;
    restaurant: CartRestaurant | null;
    multiple_restaurants?: boolean;
    items: CartItem[];
    item_count: number;
    total: number;
}

export interface OrderPreviewItem {
    dish_id: string;
    name: string;
    unit_price: number;
    quantity: number;
    subtotal: number;
}

export interface OrderPreview {
    confirmation_id: string;
    expires_at: string;
    restaurant: string;
    delivery_address: string;
    items: OrderPreviewItem[];
    subtotal: number;
    delivery_fee: number;
    total: number;
    estimated_delivery_minutes: number;
    requires_confirmation: boolean;
    high_value_confirmation_required: boolean;
}

export interface OrderItem {
    dish_id: string;
    dish_name: string;
    unit_price: number;
    quantity: number;
}

export interface OrderSummary {
    id: string;
    status: string;
    total: number;
    restaurant?: string;
    delivery_address: string;
    estimated_delivery_minutes?: number;
    created_at: string;
    updated_at?: string;
    items: OrderItem[];
}

export type ChatUiCard =
    | {
          type: "restaurants";
          items: Array<{
              external_id: string;
              name: string;
              city: string;
              cuisine?: string[];
              rating?: number | null;
              price_band?: string | number | null;
              is_open?: boolean;
          }>;
      }
    | {
          type: "dishes";
          restaurant_name?: string;
          restaurant_external_id?: string;
          items: Array<{
              id: string;
              external_id: string;
              name: string;
              price: number;
              diet_type?: string;
              jain_friendly?: boolean;
              rating?: number | null;
          }>;
      }
    | {
          type: "order_preview";
          preview: {
              confirmation_id: string;
              restaurant: string;
              delivery_address: string;
              subtotal: number;
              delivery_fee: number;
              total: number;
              estimated_delivery_minutes: number;
              high_value_confirmation_required: boolean;
              items: Array<{
                  dish_id: string;
                  name: string;
                  quantity: number;
                  subtotal: number;
              }>;
          };
      };

export interface ToolTraceItem {
    name: string;
    ok: boolean;
    duration_ms: number;
}

export interface ChatMessage {
    role: "user" | "assistant";
    content: string;
    ui_cards?: ChatUiCard[];
    tool_trace?: ToolTraceItem[];
}

export interface DishGroup {
    baseName: string;
    variants: Array<{
        dish: Dish;
        label: string;
    }>;
}

export function getDishVariantLabel(dishName: string): string {
    const match = dishName.match(/\((Regular|Large|Combo|Special|Family|Mini)\)\s*$/i);
    return match ? match[1] : "Standard";
}

export function groupDishesByBaseName(dishes: Dish[]): DishGroup[] {
    const map = new Map<string, DishGroup>();
    const order: string[] = [];

    for (const dish of dishes) {
        const base = getBaseDishName(dish.name);
        const key = base.toLowerCase();
        if (!map.has(key)) {
            map.set(key, { baseName: base, variants: [] });
            order.push(key);
        }
        map.get(key)!.variants.push({
            dish,
            label: getDishVariantLabel(dish.name),
        });
    }

    const rank: Record<string, number> = {
        Standard: 0,
        Mini: 1,
        Regular: 2,
        Large: 3,
        Combo: 4,
        Special: 5,
        Family: 6,
    };

    return order.map((key) => {
        const group = map.get(key)!;
        // Deduplicate exact identical options (same label, price, and spice level)
        const seen = new Set<string>();
        const deduped = group.variants.filter((v) => {
            const sig = `${v.label}|${v.dish.price}|${v.dish.spice_level ?? ""}|${v.dish.prep_time ?? ""}|${v.dish.diet_type}`;
            if (seen.has(sig)) return false;
            seen.add(sig);
            return true;
        });

        deduped.sort(
            (a, b) => (rank[a.label] ?? 9) - (rank[b.label] ?? 9) || a.dish.price - b.dish.price
        );

        // Disambiguate remaining duplicate labels cleanly (e.g., "Standard #2" or "Regular (Hot)")
        const labelCounts = new Map<string, number>();
        for (const v of deduped) {
            labelCounts.set(v.label, (labelCounts.get(v.label) ?? 0) + 1);
        }
        const labelSeen = new Map<string, number>();
        const labeled = deduped.map((v) => {
            if ((labelCounts.get(v.label) ?? 0) > 1) {
                const idx = (labelSeen.get(v.label) ?? 0) + 1;
                labelSeen.set(v.label, idx);
                return {
                    ...v,
                    label: idx === 1 ? v.label : `${v.label} #${idx}`,
                };
            }
            return v;
        });

        return { baseName: group.baseName, variants: labeled };
    });
}

export function formatPriceBand(priceBand: string | number | null): string {
    if (priceBand == null || priceBand === "") return "₹₹";
    const num = Number(priceBand);
    if (num === 1) return "₹ Budget";
    if (num === 2) return "₹₹ Mid-range";
    if (num === 3) return "₹₹₹ Premium";
    return String(priceBand);
}

export function formatSpiceLevel(
    spiceLevel: string | number | null
): { label: string; flames: number; tone: "mild" | "medium" | "hot" } | null {
    if (spiceLevel == null || spiceLevel === "") return null;
    const raw = String(spiceLevel).trim().toLowerCase();
    const num = Number(raw);

    if (!Number.isNaN(num)) {
        if (num <= 0) return { label: "Not spicy", flames: 0, tone: "mild" };
        if (num === 1) return { label: "Mild", flames: 1, tone: "mild" };
        if (num === 2) return { label: "Medium", flames: 2, tone: "medium" };
        if (num === 3) return { label: "Spicy", flames: 3, tone: "hot" };
        return { label: "Very spicy", flames: Math.min(4, num), tone: "hot" };
    }

    if (raw.includes("mild") || raw.includes("low")) {
        return { label: "Mild", flames: 1, tone: "mild" };
    }
    if (raw.includes("med")) {
        return { label: "Medium", flames: 2, tone: "medium" };
    }
    if (raw.includes("extra") || raw.includes("very")) {
        return { label: "Very spicy", flames: 4, tone: "hot" };
    }
    return { label: raw, flames: 2, tone: "hot" };
}

export function getBaseDishName(dishName: string): string {
    return dishName
        .replace(/\s*\((Regular|Large|Combo|Special|Family|Mini)\)\s*$/i, "")
        .trim();
}
