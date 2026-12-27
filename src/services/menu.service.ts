
import { createSupabaseAdminClient } from "../lib/supabase/admin";
import { dishContainsExcludedAllergen } from "../lib/allergens";
export interface MenuSearchOptions {
    restaurantId: string;
    diet?: "veg" | "jain" | "eggetarian" | "nonveg";
    allergens?: string[];
    maxPrice?: number;
}

export async function getRestaurantMenu(options: MenuSearchOptions) {
    const supabase = createSupabaseAdminClient();

    if (!options.restaurantId.trim()) {
        throw new Error("Restaurant ID is required.");
    }

    // Find the restaurant using its original dataset ID.
    const { data: restaurant, error: restaurantError } = await supabase
        .from("restaurants")
        .select("id, external_id, name, city, is_open")
        .eq("external_id", options.restaurantId.trim())
        .maybeSingle();

    if (restaurantError) {
        throw new Error("Unable to retrieve restaurant.");
    }

    if (!restaurant) {
        throw new Error("Restaurant not found.");
    }

    // Retrieve available dishes belonging to this restaurant.
    let query = supabase
        .from("dishes")
        .select(
            "id, external_id, restaurant_id, name, description, price, diet_type, is_vegetarian, jain_friendly, spice_level, allergens, prep_time, rating, available"
        )
        .eq("restaurant_id", restaurant.id)
        .eq("available", true)
        .order("rating", { ascending: false });

    if (options.maxPrice !== undefined) {
        if (!Number.isFinite(options.maxPrice) || options.maxPrice < 0) {
            throw new Error("Invalid maximum price.");
        }

        query = query.lte("price", options.maxPrice);
    }

    const { data: dishes, error } = await query;

    if (error) {
        console.error("Menu retrieval error:", error.message);
        throw new Error("Unable to retrieve restaurant menu.");
    }

    const allowedDietTypes: Record<string, string[]> = {
        veg: ["veg"],
        jain: ["veg"],
        eggetarian: ["veg", "egg"],
        nonveg: ["veg", "egg", "nonveg"],
    };

    let filteredDishes = dishes ?? [];

    // Apply dietary restrictions.
    if (options.diet) {
        const allowed = allowedDietTypes[options.diet];

        filteredDishes = filteredDishes.filter((dish) => {
            if (!allowed.includes(dish.diet_type)) return false;

            if (options.diet === "jain" && !dish.jain_friendly) {
                return false;
            }

            return true;
        });
    }

    // Exclude dishes containing any user-declared allergens (canonical alias matching).
    if ((options.allergens ?? []).length > 0) {
        filteredDishes = filteredDishes.filter(
            (dish) =>
                !dishContainsExcludedAllergen(
                    dish.allergens,
                    options.allergens
                )
        );
    }

    return {
        success: true,
        restaurant: {
            id: restaurant.external_id,
            name: restaurant.name,
            city: restaurant.city,
            is_open: restaurant.is_open,
        },
        count: filteredDishes.length,
        dishes: filteredDishes,
    };
}

export async function getPopularDishes(options: {
    city: string;
    diet?: "veg" | "jain" | "eggetarian" | "nonveg";
    allergens?: string[];
    limit?: number;
}) {
    const supabase = createSupabaseAdminClient();

    const { data: restaurants, error: restError } = await supabase
        .from("restaurants")
        .select("id, external_id, name, city, cuisine, is_open, rating")
        .ilike("city", options.city.trim())
        .eq("is_open", true)
        .order("rating", { ascending: false })
        .limit(40);

    if (restError) {
        throw new Error("Unable to retrieve restaurants for popular dishes.");
    }

    if (!restaurants || restaurants.length === 0) {
        return { success: true, count: 0, dishes: [] };
    }

    const restMap = new Map(restaurants.map((r) => [r.id, r]));
    const restIds = restaurants.map((r) => r.id);

    const { data: dishes, error: dishError } = await supabase
        .from("dishes")
        .select(
            "id, external_id, restaurant_id, name, description, price, diet_type, is_vegetarian, jain_friendly, spice_level, allergens, prep_time, rating, available"
        )
        .in("restaurant_id", restIds)
        .eq("available", true)
        .order("rating", { ascending: false })
        .limit(120);

    if (dishError) {
        throw new Error("Unable to retrieve popular dishes.");
    }

    const allowedDietTypes: Record<string, string[]> = {
        veg: ["veg"],
        jain: ["veg"],
        eggetarian: ["veg", "egg"],
        nonveg: ["veg", "egg", "nonveg"],
    };

    const seenBaseNames = new Set<string>();
    const results = [];
    const maxItems = Math.min(options.limit ?? 12, 24);

    for (const dish of dishes ?? []) {
        if (options.diet) {
            const allowed = allowedDietTypes[options.diet];
            if (!allowed?.includes(dish.diet_type)) continue;
            if (options.diet === "jain" && !dish.jain_friendly) continue;
        }

        if ((options.allergens ?? []).length > 0) {
            if (
                dishContainsExcludedAllergen(
                    dish.allergens,
                    options.allergens
                )
            ) {
                continue;
            }
        }

        const baseName = dish.name
            .replace(/\s*\((Regular|Large|Combo|Special|Family|Mini)\)\s*$/i, "")
            .trim()
            .toLowerCase();

        if (seenBaseNames.has(baseName)) continue;
        seenBaseNames.add(baseName);

        const restaurant = restMap.get(dish.restaurant_id);
        if (!restaurant) continue;

        results.push({
            ...dish,
            restaurant: {
                id: restaurant.id,
                external_id: restaurant.external_id,
                name: restaurant.name,
                city: restaurant.city,
                is_open: restaurant.is_open,
                cuisine: restaurant.cuisine,
            },
        });

        if (results.length >= maxItems) break;
    }

    return {
        success: true,
        count: results.length,
        dishes: results,
    };
}
