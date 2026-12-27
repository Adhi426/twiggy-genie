
import { createSupabaseAdminClient } from "../lib/supabase/admin";
import { dishContainsExcludedAllergen } from "../lib/allergens";

interface CartUser {
    id: string;
    profile: {
        diet: "veg" | "jain" | "eggetarian" | "nonveg";
        allergens: string[];
        city: string;
        budget: number;
    };
}

const allowedDietTypes: Record<string, string[]> = {
    veg: ["veg"],
    jain: ["veg"],
    eggetarian: ["veg", "egg"],
    nonveg: ["veg", "egg", "nonveg"],
};


export async function addToCart(
    user: CartUser,
    dishExternalId: string,
    quantity: number
) {
    const supabase = createSupabaseAdminClient();

    const requestedId = dishExternalId.trim();

    if (!requestedId) {
        throw new Error("Dish ID is required.");
    }

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
        throw new Error("Quantity must be between 1 and 20.");
    }

    // Resolve either the dataset external ID or Supabase UUID.
    const initialDishQuery = await supabase
        .from("dishes")
        .select(
            "id, external_id, restaurant_id, name, price, diet_type, jain_friendly, allergens, available"
        )
        .eq("external_id", requestedId)
        .maybeSingle();

    if (initialDishQuery.error) {
        throw new Error(
            `Unable to retrieve dish: ${initialDishQuery.error.message}`
        );
    }

    let dish = initialDishQuery.data;

    // If external ID did not match, try the internal UUID.
    if (!dish) {
        const uuidPattern =
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

        if (uuidPattern.test(requestedId)) {
            const result = await supabase
                .from("dishes")
                .select(
                    "id, external_id, restaurant_id, name, price, diet_type, jain_friendly, allergens, available"
                )
                .eq("id", requestedId)
                .maybeSingle();

            if (result.error) {
                throw new Error(
                    `Unable to retrieve dish: ${result.error.message}`
                );
            }

            dish = result.data;
        }
    }

    if (!dish || !dish.available) {
        throw new Error("Dish is unavailable.");
    }

    // Enforce dietary restrictions.
    const allowed = allowedDietTypes[user.profile.diet];

    if (!allowed?.includes(dish.diet_type)) {
        throw new Error(
            "This dish does not match your dietary preference."
        );
    }

    if (user.profile.diet === "jain" && !dish.jain_friendly) {
        throw new Error("This dish is not Jain-friendly.");
    }

    // Enforce allergen restrictions using canonical alias matching (e.g. "peanuts" -> "peanut").
    const matchedAllergen = dishContainsExcludedAllergen(
        dish.allergens,
        user.profile.allergens
    );

    if (matchedAllergen) {
        throw new Error(
            `This dish contains an excluded allergen (${matchedAllergen}) from your profile.`
        );
    }

    // Check restaurant availability and registered city.
    const { data: restaurant, error: restaurantError } = await supabase
        .from("restaurants")
        .select("id, name, city, is_open")
        .eq("id", dish.restaurant_id)
        .maybeSingle();

    if (restaurantError || !restaurant) {
        throw new Error("Unable to retrieve restaurant.");
    }

    if (!restaurant.is_open) {
        throw new Error("This restaurant is currently closed.");
    }

    if (
        restaurant.city.trim().toLowerCase() !==
        user.profile.city.trim().toLowerCase()
    ) {
        throw new Error(
            "Restaurant is outside your registered city."
        );
    }

    // Find the user's active cart.
    const { data: existingCart, error: cartError } = await supabase
        .from("carts")
        .select("id")
        .eq("user_id", user.id)
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

    if (cartError) {
        console.error("SUPABASE ADD CART ERROR:", cartError);
        throw new Error(
            `Unable to retrieve cart: ${cartError.message}`
        );
    }

    let cartId = existingCart?.id;

    // Create a cart if one does not exist (race-safe for concurrent Add clicks).
    if (!cartId) {
        const { data: newCart, error: createError } = await supabase
            .from("carts")
            .insert({
                user_id: user.id,
                status: "active",
            })
            .select("id")
            .single();

        if (createError || !newCart) {
            const isDuplicateActiveCart =
                createError?.code === "23505" ||
                createError?.message?.includes("one_active_cart_per_user") ||
                createError?.message?.toLowerCase().includes("duplicate key");

            if (isDuplicateActiveCart) {
                // Another concurrent request created the active cart moments earlier; reuse it.
                const { data: retryCart, error: retryError } = await supabase
                    .from("carts")
                    .select("id")
                    .eq("user_id", user.id)
                    .eq("status", "active")
                    .order("created_at", { ascending: false })
                    .limit(1)
                    .maybeSingle();

                if (retryError || !retryCart?.id) {
                    console.error("SUPABASE RETRY CART ERROR:", retryError);
                    throw new Error("Unable to retrieve active cart.");
                }

                cartId = retryCart.id;
            } else {
                console.error("SUPABASE CREATE CART ERROR:", createError);
                throw new Error(
                    `Unable to create cart: ${createError?.message || "No cart returned"}`
                );
            }
        } else {
            cartId = newCart.id;
        }
    }

    // Check whether the dish already exists in the cart.
    const { data: existingItem, error: itemError } = await supabase
        .from("cart_items")
        .select("id, quantity")
        .eq("cart_id", cartId)
        .eq("dish_id", dish.id)
        .maybeSingle();

    if (itemError) {
        throw new Error("Unable to retrieve cart item.");
    }

    if (existingItem) {
        const newQuantity = existingItem.quantity + quantity;

        if (newQuantity > 20) {
            throw new Error("Maximum quantity per dish is 20.");
        }

        const { error: updateError } = await supabase
            .from("cart_items")
            .update({ quantity: newQuantity })
            .eq("id", existingItem.id);

        if (updateError) {
            throw new Error(
                `Unable to update cart item: ${updateError.message}`
            );
        }
    } else {
        const { error: insertError } = await supabase
            .from("cart_items")
            .insert({
                cart_id: cartId,
                dish_id: dish.id,
                quantity,
            });

        if (insertError) {
            throw new Error(
                `Unable to add dish to cart: ${insertError.message}`
            );
        }
    }

    return {
        success: true,
        message: "Dish added to cart successfully.",
        cart_id: cartId,
        dish: {
            id: dish.external_id,
            name: dish.name,
            price: Number(dish.price),
            quantity_added: quantity,
        },
    };
}


export async function viewCart(userId: string) {
    const supabase = createSupabaseAdminClient();

    const { data: cart, error: cartError } = await supabase
        .from("carts")
        .select("id, status, created_at")
        .eq("user_id", userId)
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

    if (cartError) {
        console.error("SUPABASE CART ERROR:", cartError);
        throw new Error(`Unable to retrieve cart: ${cartError.message}`);
    }
    if (!cart) {
        return {
            success: true,
            message: "Your cart is empty.",
            items: [],
            item_count: 0,
            total: 0,
        };
    }

    const { data: cartItems, error: itemsError } = await supabase
        .from("cart_items")
        .select("id, dish_id, quantity")
        .eq("cart_id", cart.id);

    if (itemsError) throw new Error("Unable to retrieve cart items.");

    const items = cartItems ?? [];
    const dishIds = items.map((item) => item.dish_id);

    if (dishIds.length === 0) {
        return {
            success: true,
            cart_id: cart.id,
            items: [],
            item_count: 0,
            total: 0,
        };
    }

    const { data: dishes, error: dishesError } = await supabase
        .from("dishes")
        .select("id, external_id, restaurant_id, name, price, diet_type")
        .in("id", dishIds);

    if (dishesError) throw new Error("Unable to retrieve dish details.");

    const dishMap = new Map(
        (dishes ?? []).map((dish) => [dish.id, dish])
    );

    const restaurantIds = Array.from(
        new Set((dishes ?? []).map((dish) => dish.restaurant_id).filter(Boolean))
    );

    let restaurant: {
        id: string;
        external_id: string;
        name: string;
        city: string;
        is_open: boolean;
    } | null = null;

    if (restaurantIds.length === 1) {
        const { data: restData } = await supabase
            .from("restaurants")
            .select("id, external_id, name, city, is_open")
            .eq("id", restaurantIds[0])
            .maybeSingle();

        restaurant = restData ?? null;
    }

    const resultItems = items.map((item) => {
        const dish = dishMap.get(item.dish_id);

        if (!dish) {
            throw new Error("A dish in your cart is no longer available.");
        }

        return {
            dish_id: dish.external_id,
            database_dish_id: dish.id,
            name: dish.name,
            diet_type: dish.diet_type,
            price: Number(dish.price),
            quantity: item.quantity,
            subtotal: Number(dish.price) * item.quantity,
        };
    });

    const total = resultItems.reduce(
        (sum, item) => sum + item.subtotal,
        0
    );

    return {
        success: true,
        cart_id: cart.id,
        restaurant,
        multiple_restaurants: restaurantIds.length > 1,
        items: resultItems,
        item_count: resultItems.reduce(
            (sum, item) => sum + item.quantity,
            0
        ),
        total,
    };
}

async function resolveDishUuid(
    supabase: ReturnType<typeof createSupabaseAdminClient>,
    dishId: string
): Promise<string | null> {
    const requestedId = dishId.trim();
    if (!requestedId) return null;

    const { data: byExternal } = await supabase
        .from("dishes")
        .select("id")
        .eq("external_id", requestedId)
        .maybeSingle();

    if (byExternal?.id) return byExternal.id;

    const uuidPattern =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (uuidPattern.test(requestedId)) {
        return requestedId;
    }

    return null;
}

export async function updateCartItemQuantity(
    userId: string,
    dishId: string,
    quantity: number
) {
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 20) {
        throw new Error("Quantity must be between 0 and 20.");
    }

    if (quantity === 0) {
        return removeCartItem(userId, dishId);
    }

    const supabase = createSupabaseAdminClient();
    const dishUuid = await resolveDishUuid(supabase, dishId);

    if (!dishUuid) {
        throw new Error("Dish not found.");
    }

    const { data: cart, error: cartError } = await supabase
        .from("carts")
        .select("id")
        .eq("user_id", userId)
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

    if (cartError || !cart) {
        throw new Error("Active cart not found.");
    }

    const { data: updated, error: updateError } = await supabase
        .from("cart_items")
        .update({ quantity })
        .eq("cart_id", cart.id)
        .eq("dish_id", dishUuid)
        .select("id")
        .maybeSingle();

    if (updateError) {
        throw new Error(`Unable to update cart item: ${updateError.message}`);
    }

    if (!updated) {
        throw new Error("Item not found in your cart.");
    }

    return viewCart(userId);
}

export async function removeCartItem(userId: string, dishId: string) {
    const supabase = createSupabaseAdminClient();
    const dishUuid = await resolveDishUuid(supabase, dishId);

    if (!dishUuid) {
        throw new Error("Dish not found.");
    }

    const { data: cart, error: cartError } = await supabase
        .from("carts")
        .select("id")
        .eq("user_id", userId)
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

    if (cartError || !cart) {
        return viewCart(userId);
    }

    const { error: deleteError } = await supabase
        .from("cart_items")
        .delete()
        .eq("cart_id", cart.id)
        .eq("dish_id", dishUuid);

    if (deleteError) {
        throw new Error(`Unable to remove cart item: ${deleteError.message}`);
    }

    return viewCart(userId);
}

export async function clearCart(userId: string) {
    const supabase = createSupabaseAdminClient();

    const { data: cart, error: cartError } = await supabase
        .from("carts")
        .select("id")
        .eq("user_id", userId)
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

    if (cartError || !cart) {
        return viewCart(userId);
    }

    const { error: deleteError } = await supabase
        .from("cart_items")
        .delete()
        .eq("cart_id", cart.id);

    if (deleteError) {
        throw new Error(`Unable to clear cart: ${deleteError.message}`);
    }

    return viewCart(userId);
}
