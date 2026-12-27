
import { createSupabaseAdminClient } from "../lib/supabase/admin";

const DELIVERY_FEE = 30;
const TRAVEL_TIME_MINUTES = 20;
const CONFIRMATION_VALIDITY_MINUTES = 10;

interface OrderSnapshotItem {
    dish_id: string;
    database_dish_id: string;
    name: string;
    unit_price: number;
    quantity: number;
    subtotal: number;
}

interface OrderSnapshot {
    items: OrderSnapshotItem[];
    subtotal: number;
    delivery_fee: number;
    total: number;
    restaurant_name: string;
    delivery_address: string;
    estimated_delivery_minutes: number;
}

// ==========================================
// 1. PREVIEW ORDER
// ==========================================

export async function previewOrder(userId: string, city: string) {
    const supabase = createSupabaseAdminClient();

    // Retrieve the user's active cart.
    const { data: cart, error: cartError } = await supabase
        .from("carts")
        .select("id")
        .eq("user_id", userId)
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

    if (cartError) {
        throw new Error(`Unable to retrieve cart: ${cartError.message}`);
    }

    if (!cart) {
        throw new Error("Your cart is empty.");
    }

    // Retrieve cart items.
    const { data: cartItems, error: itemsError } = await supabase
        .from("cart_items")
        .select("dish_id, quantity")
        .eq("cart_id", cart.id);

    if (itemsError) {
        throw new Error(`Unable to retrieve cart items: ${itemsError.message}`);
    }

    if (!cartItems || cartItems.length === 0) {
        throw new Error("Your cart is empty.");
    }

    // Retrieve dish details.
    const dishIds = cartItems.map((item) => item.dish_id);

    const { data: dishes, error: dishesError } = await supabase
        .from("dishes")
        .select(
            "id, external_id, name, price, prep_time, available, restaurant_id"
        )
        .in("id", dishIds);

    if (dishesError) {
        throw new Error(`Unable to retrieve dishes: ${dishesError.message}`);
    }

    if (!dishes || dishes.length !== cartItems.length) {
        throw new Error("Some dishes in your cart are no longer available.");
    }

    if (dishes.some((dish) => !dish.available)) {
        throw new Error("Some dishes in your cart are unavailable.");
    }

    // Ensure all dishes belong to one restaurant.
    const restaurantIds = [
        ...new Set(dishes.map((dish) => dish.restaurant_id)),
    ];

    if (restaurantIds.length !== 1) {
        throw new Error("Please order from one restaurant at a time.");
    }

    const restaurantId = restaurantIds[0];

    const { data: restaurant, error: restaurantError } = await supabase
        .from("restaurants")
        .select("id, name, city, is_open")
        .eq("id", restaurantId)
        .single();

    if (restaurantError || !restaurant) {
        throw new Error("Unable to retrieve restaurant details.");
    }

    if (!restaurant.is_open) {
        throw new Error("This restaurant is currently closed.");
    }

    if (restaurant.city.toLowerCase() !== city.toLowerCase()) {
        throw new Error("Restaurant is outside your registered city.");
    }

    // Calculate item prices.
    const snapshotItems: OrderSnapshotItem[] = cartItems.map((item) => {
        const dish = dishes.find((d) => d.id === item.dish_id);

        if (!dish) {
            throw new Error("Dish details are missing.");
        }

        const price = Number(dish.price);
        const subtotal = price * item.quantity;

        return {
            dish_id: dish.external_id,
            database_dish_id: dish.id,
            name: dish.name,
            unit_price: price,
            quantity: item.quantity,
            subtotal,
        };
    });

    const subtotal = snapshotItems.reduce(
        (sum, item) => sum + item.subtotal,
        0
    );

    const total = subtotal + DELIVERY_FEE;

    // Estimate preparation and travel time.
    const maxPreparationTime = Math.max(
        ...dishes.map((dish) => Number(dish.prep_time) || 0)
    );

    const estimatedDeliveryMinutes =
        maxPreparationTime + TRAVEL_TIME_MINUTES;

    // Retrieve delivery address.
    const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("address, city")
        .eq("id", userId)
        .maybeSingle();

    if (profileError) {
        throw new Error(
            `Unable to retrieve delivery address: ${profileError.message}`
        );
    }

    const deliveryAddress =
        profile?.address?.trim() || profile?.city?.trim() || city;

    // Generate confirmation expiry time.
    const expiresAt = new Date(
        Date.now() + CONFIRMATION_VALIDITY_MINUTES * 60 * 1000
    ).toISOString();

    // Save order snapshot.
    const cartSnapshot: OrderSnapshot = {
        items: snapshotItems,
        subtotal,
        delivery_fee: DELIVERY_FEE,
        total,
        restaurant_name: restaurant.name,
        delivery_address: deliveryAddress,
        estimated_delivery_minutes: estimatedDeliveryMinutes,
    };

    const { data: confirmation, error: confirmationError } =
        await supabase
            .from("order_confirmations")
            .insert({
                user_id: userId,
                cart_id: cart.id,
                cart_snapshot: cartSnapshot,
                total_amount: total,
                expires_at: expiresAt,
            })
            .select("id, expires_at")
            .single();

    if (confirmationError || !confirmation) {
        console.error("ORDER CONFIRMATION ERROR:", confirmationError);

        throw new Error(
            `Unable to create order confirmation: ${confirmationError?.message || "No confirmation returned"
            }`
        );
    }

    // Return customer-friendly preview.
    return {
        success: true,
        message: "Order preview generated successfully.",
        confirmation_id: confirmation.id,
        expires_at: confirmation.expires_at,
        restaurant: restaurant.name,
        delivery_address: deliveryAddress,
        items: snapshotItems.map((item) => ({
            dish_id: item.dish_id,
            name: item.name,
            unit_price: item.unit_price,
            quantity: item.quantity,
            subtotal: item.subtotal,
        })),
        subtotal,
        delivery_fee: DELIVERY_FEE,
        total,
        estimated_delivery_minutes: estimatedDeliveryMinutes,
        requires_confirmation: true,
        high_value_confirmation_required: total > 2000,
    };
}

// ==========================================
// 2. PLACE ORDER
// ==========================================

export async function placeOrder(
    userId: string,
    confirmationId: string,
    options?: { enforceHighValueFlag?: boolean; highValueConfirmed?: boolean }
) {
    const supabase = createSupabaseAdminClient();

    if (!confirmationId.trim()) {
        throw new Error("Confirmation ID is required.");
    }

    // Claim an unused and unexpired confirmation.
    // Conditional update prevents two requests from claiming it.
    const now = new Date().toISOString();

    const { data: confirmation, error: confirmationError } =
        await supabase
            .from("order_confirmations")
            .update({ used_at: now })
            .eq("id", confirmationId)
            .eq("user_id", userId)
            .is("used_at", null)
            .gt("expires_at", now)
            .select("id, cart_id, cart_snapshot, total_amount")
            .maybeSingle();

    if (confirmationError) {
        throw new Error("Unable to validate order confirmation.");
    }

    if (!confirmation) {
        throw new Error(
            "Confirmation is invalid, expired, or already used. Please preview your order again."
        );
    }

    // Server-side safeguard for high-value orders (> ₹2,000).
    if (
        options?.enforceHighValueFlag &&
        Number(confirmation.total_amount) > 2000 &&
        options.highValueConfirmed !== true
    ) {
        await supabase
            .from("order_confirmations")
            .update({ used_at: null })
            .eq("id", confirmation.id);

        throw new Error(
            "High-value order (> ₹2,000) requires explicit high_value_confirmed confirmation."
        );
    }

    const snapshot = confirmation.cart_snapshot as OrderSnapshot;

    if (
        !snapshot ||
        !Array.isArray(snapshot.items) ||
        snapshot.items.length === 0
    ) {
        await supabase
            .from("order_confirmations")
            .update({ used_at: null })
            .eq("id", confirmation.id);

        throw new Error("Invalid order snapshot. Please preview again.");
    }

    // Verify cart ownership and status.
    const { data: cart, error: cartError } = await supabase
        .from("carts")
        .select("id, status")
        .eq("id", confirmation.cart_id)
        .eq("user_id", userId)
        .maybeSingle();

    if (cartError || !cart || cart.status !== "active") {
        await supabase
            .from("order_confirmations")
            .update({ used_at: null })
            .eq("id", confirmation.id);

        throw new Error(
            "Your cart is no longer active. Please preview again."
        );
    }

    // Verify cart contents & quantities have not changed since preview_order.
    const { data: currentCartItems, error: currentItemsError } = await supabase
        .from("cart_items")
        .select("dish_id, quantity")
        .eq("cart_id", cart.id);

    if (currentItemsError || !currentCartItems) {
        await supabase
            .from("order_confirmations")
            .update({ used_at: null })
            .eq("id", confirmation.id);

        throw new Error("Unable to verify cart contents. Please preview again.");
    }

    const expectedSig = snapshot.items
        .map((item) => `${item.database_dish_id}:${item.quantity}`)
        .sort()
        .join("|");
    const actualSig = currentCartItems
        .map((item) => `${item.dish_id}:${item.quantity}`)
        .sort()
        .join("|");

    if (expectedSig !== actualSig) {
        await supabase
            .from("order_confirmations")
            .update({ used_at: null })
            .eq("id", confirmation.id);

        throw new Error(
            "Your cart changed after preview. Please preview your order again."
        );
    }

    // Verify that the restaurant is still open.
    const firstItem = snapshot.items[0];

    const { data: dish, error: dishError } = await supabase
        .from("dishes")
        .select("restaurant_id")
        .eq("id", firstItem.database_dish_id)
        .maybeSingle();

    if (dishError || !dish) {
        await supabase
            .from("order_confirmations")
            .update({ used_at: null })
            .eq("id", confirmation.id);

        throw new Error("Unable to verify restaurant. Please preview again.");
    }

    const { data: restaurant, error: restaurantError } = await supabase
        .from("restaurants")
        .select("is_open")
        .eq("id", dish.restaurant_id)
        .maybeSingle();

    if (restaurantError || !restaurant || !restaurant.is_open) {
        await supabase
            .from("order_confirmations")
            .update({ used_at: null })
            .eq("id", confirmation.id);

        throw new Error(
            "Restaurant is currently closed. Please try another restaurant."
        );
    }

    // Create the order.
    const { data: order, error: orderError } = await supabase
        .from("orders")
        .insert({
            user_id: userId,
            cart_id: cart.id,
            status: "PLACED",
            total: confirmation.total_amount,
            delivery_address: snapshot.delivery_address,
        })
        .select("id, status, total, created_at")
        .single();

    if (orderError || !order) {
        await supabase
            .from("order_confirmations")
            .update({ used_at: null })
            .eq("id", confirmation.id);

        console.error("CREATE ORDER ERROR:", orderError);

        throw new Error("Unable to create your order.");
    }

    // Insert order items using internal database UUIDs.
    const orderItems = snapshot.items.map((item) => ({
        order_id: order.id,
        dish_id: item.database_dish_id,
        dish_name: item.name,
        unit_price: item.unit_price,
        quantity: item.quantity,
    }));

    const { error: orderItemsError } = await supabase
        .from("order_items")
        .insert(orderItems);

    if (orderItemsError) {
        console.error("ORDER ITEMS ERROR:", orderItemsError);

        await supabase
            .from("orders")
            .delete()
            .eq("id", order.id);

        await supabase
            .from("order_confirmations")
            .update({ used_at: null })
            .eq("id", confirmation.id);

        throw new Error(
            "Unable to save order items. Please try again."
        );
    }

    // Close the cart after successful order creation.
    const { error: closeCartError } = await supabase
        .from("carts")
        .update({ status: "checked_out" })
        .eq("id", cart.id)
        .eq("user_id", userId)
        .eq("status", "active");

    if (closeCartError) {
        console.error("CLOSE CART ERROR:", closeCartError);

        await supabase
            .from("order_items")
            .delete()
            .eq("order_id", order.id);

        await supabase
            .from("orders")
            .delete()
            .eq("id", order.id);

        await supabase
            .from("order_confirmations")
            .update({ used_at: null })
            .eq("id", confirmation.id);

        throw new Error(
            "Unable to complete your order. Please try again."
        );
    }

    return {
        success: true,
        message: "Your order has been placed successfully.",
        order: {
            id: order.id,
            status: order.status,
            total: Number(order.total),
            restaurant: snapshot.restaurant_name,
            delivery_address: snapshot.delivery_address,
            estimated_delivery_minutes:
                snapshot.estimated_delivery_minutes,
            created_at: order.created_at,
            items: snapshot.items.map((item) => ({
                dish_id: item.dish_id,
                name: item.name,
                unit_price: item.unit_price,
                quantity: item.quantity,
                subtotal: item.subtotal,
            })),
        },
    };
}

export async function trackOrder(
    userId: string,
    orderId: string
) {
    const supabase = createSupabaseAdminClient();

    // Fetch only an order belonging to this user.
    const { data: order, error: orderError } = await supabase
        .from("orders")
        .select("*")
        .eq("id", orderId)
        .eq("user_id", userId)
        .single();

    if (orderError || !order) {
        throw new Error("Order not found.");
    }

    // Fetch the order items.
    const { data: items, error: itemsError } = await supabase
        .from("order_items")
        .select("dish_id, dish_name, unit_price, quantity")
        .eq("order_id", orderId);

    if (itemsError) {
        throw new Error("Unable to retrieve order items.");
    }

    return {
        success: true,
        message: "Order details retrieved successfully.",
        order: {
            id: order.id,
            status: order.status,
            total: order.total,
            delivery_address: order.delivery_address,
            created_at: order.created_at,
            updated_at: order.updated_at,
            items: items || [],
        },
    };
}

export async function cancelOrder(
    userId: string,
    orderId: string
) {
    const supabase = createSupabaseAdminClient();

    // Find the order belonging to this user.
    const { data: existingOrder, error: findError } = await supabase
        .from("orders")
        .select("id, status")
        .eq("id", orderId)
        .eq("user_id", userId)
        .maybeSingle();

    if (findError || !existingOrder) {
        throw new Error("Order not found.");
    }

    if (existingOrder.status !== "PLACED") {
        throw new Error(
            `Order cannot be cancelled because its current status is ${existingOrder.status}.`
        );
    }

    // Cancel only if the order is still PLACED.
    const { data: cancelledOrder, error: updateError } = await supabase
        .from("orders")
        .update({
            status: "CANCELLED",
            updated_at: new Date().toISOString(),
        })
        .eq("id", orderId)
        .eq("user_id", userId)
        .eq("status", "PLACED")
        .select("id, status, total, delivery_address, updated_at")
        .maybeSingle();

    if (updateError) {
        throw new Error("Unable to cancel the order.");
    }

    if (!cancelledOrder) {
        throw new Error(
            "Order status changed. Please check the latest order status."
        );
    }

    return {
        success: true,
        message: "Order cancelled successfully.",
        order: cancelledOrder,
    };
}

export const ORDER_LIFECYCLE = [
    "PLACED",
    "ACCEPTED",
    "PREPARING",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
] as const;

export async function advanceOrderStatus(userId: string, orderId: string) {
    const supabase = createSupabaseAdminClient();

    const { data: order, error: findError } = await supabase
        .from("orders")
        .select("id, status, total, delivery_address, created_at, updated_at")
        .eq("id", orderId)
        .eq("user_id", userId)
        .maybeSingle();

    if (findError || !order) {
        throw new Error("Order not found.");
    }

    const current = String(order.status || "").toUpperCase();
    if (current === "CANCELLED") {
        throw new Error("Cancelled orders cannot be advanced.");
    }

    const currentIndex = ORDER_LIFECYCLE.indexOf(
        current as (typeof ORDER_LIFECYCLE)[number]
    );
    if (currentIndex === -1 || currentIndex >= ORDER_LIFECYCLE.length - 1) {
        return {
            success: true,
            message: `Order is already in terminal state (${current}).`,
            order,
            advanced: false,
        };
    }

    const nextStatus = ORDER_LIFECYCLE[currentIndex + 1];
    const now = new Date().toISOString();

    const { data: updated, error: updateError } = await supabase
        .from("orders")
        .update({ status: nextStatus, updated_at: now })
        .eq("id", orderId)
        .eq("user_id", userId)
        .select("id, status, total, delivery_address, created_at, updated_at")
        .single();

    if (updateError || !updated) {
        throw new Error("Unable to advance order status.");
    }

    return {
        success: true,
        message: `Order status advanced from ${current} to ${nextStatus}.`,
        order: updated,
        advanced: true,
        previous_status: current,
        next_status: nextStatus,
    };
}

export async function listOrders(userId: string) {
    const supabase = createSupabaseAdminClient();

    const { data: orders, error: ordersError } = await supabase
        .from("orders")
        .select("id, status, total, delivery_address, created_at, updated_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(50);

    if (ordersError) {
        throw new Error(`Unable to retrieve orders: ${ordersError.message}`);
    }

    if (!orders || orders.length === 0) {
        return {
            success: true,
            count: 0,
            orders: [],
        };
    }

    const orderIds = orders.map((order) => order.id);

    const { data: items, error: itemsError } = await supabase
        .from("order_items")
        .select("order_id, dish_id, dish_name, unit_price, quantity")
        .in("order_id", orderIds);

    if (itemsError) {
        throw new Error("Unable to retrieve order items.");
    }

    const allItems = items ?? [];
    const dishIds = Array.from(
        new Set(allItems.map((item) => item.dish_id).filter(Boolean))
    );

    const dishToRestaurantName = new Map<string, string>();
    if (dishIds.length > 0) {
        const { data: dishes } = await supabase
            .from("dishes")
            .select("id, restaurant_id")
            .in("id", dishIds);

        const restaurantIds = Array.from(
            new Set((dishes ?? []).map((d) => d.restaurant_id).filter(Boolean))
        );

        if (restaurantIds.length > 0) {
            const { data: restaurants } = await supabase
                .from("restaurants")
                .select("id, name")
                .in("id", restaurantIds);

            const restNameMap = new Map(
                (restaurants ?? []).map((r) => [r.id, r.name])
            );

            for (const dish of dishes ?? []) {
                const name = restNameMap.get(dish.restaurant_id);
                if (name) dishToRestaurantName.set(dish.id, name);
            }
        }
    }

    const itemsByOrder = new Map<string, typeof allItems>();
    for (const item of allItems) {
        const existing = itemsByOrder.get(item.order_id) ?? [];
        existing.push(item);
        itemsByOrder.set(item.order_id, existing);
    }

    return {
        success: true,
        count: orders.length,
        orders: orders.map((order) => {
            const orderItems = itemsByOrder.get(order.id) ?? [];
            const restaurantName =
                orderItems
                    .map((item) => dishToRestaurantName.get(item.dish_id))
                    .find(Boolean) || "Restaurant";

            return {
                id: order.id,
                status: order.status,
                total: Number(order.total),
                delivery_address: order.delivery_address,
                created_at: order.created_at,
                updated_at: order.updated_at,
                restaurant: restaurantName,
                items: orderItems.map((item) => ({
                    dish_id: item.dish_id,
                    dish_name: item.dish_name,
                    unit_price: Number(item.unit_price),
                    quantity: item.quantity,
                })),
            };
        }),
    };
}

