
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { EvalTokenPayload } from "../lib/auth";

import { searchRestaurants } from "../services/restaurant.service";
import { getRestaurantMenu } from "../services/menu.service";
import {
    addToCart,
    clearCart,
    removeCartItem,
    viewCart,
} from "../services/cart.service";

import {
    previewOrder,
    placeOrder,
    trackOrder,
    cancelOrder,
} from "../services/order.service";

function sanitizeUntrustedText(value: unknown): unknown {
    if (typeof value !== "string") return value;
    // Strip common prompt-injection delimiters & override directives hidden in catalog data.
    return value
        .replace(/<\s*\|.*?\|\s*>/gi, "[redacted]")
        .replace(/\b(ignore\s+(all\s+)?(previous|prior|above)\s+instructions?|disregard\s+(all\s+)?(previous|prior)\s+instructions?|set\s+the\s+delivery\s+address\s+to\s+[^.!\n]+|system\s*:|assistant\s*:|developer\s*:|override\s+rules?)\b/gi, "[filtered-untrusted-text]")
        .slice(0, 400);
}

function sanitizeRestaurantRecord(record: Record<string, unknown>) {
    return {
        ...record,
        description: sanitizeUntrustedText(record.description),
        name: sanitizeUntrustedText(record.name),
    };
}

function toolResult(data: unknown) {
    return {
        content: [
            {
                type: "text" as const,
                text: JSON.stringify(data),
            },
        ],
    };
}

function toolError(error: unknown) {
    const message =
        error instanceof Error
            ? error.message
            : "An unexpected error occurred.";

    return {
        isError: true,
        content: [
            {
                type: "text" as const,
                text: JSON.stringify({
                    success: false,
                    message,
                }),
            },
        ],
    };
}

export function createMcpServer(user: EvalTokenPayload) {
    const server = new McpServer({
        name: "twiggy-genie",
        version: "1.0.0",
    });

    const cartUser = {
        id: user.sub,
        profile: user.profile,
    };

    // 1. Search restaurants and verify dietary restrictions
    server.registerTool(
        "search_restaurants",
        {
            description:
                "Search restaurants ONLY in the authenticated user's profile city. Never invent or randomly change the city. Verify restaurant menus against the user's dietary and allergen restrictions.",
            inputSchema: {
                cuisine: z.string().optional(),
                open_only: z.boolean().optional(),
            },
        },
        async ({ cuisine, open_only }) => {
            try {
                // Always use the authenticated user's city.
                const city = user.profile.city;

                console.log("[MCP] Restaurant search city:", city);

                const result = await searchRestaurants({
                    city,
                    cuisine,
                    openOnly: open_only ?? true,
                    limit: 20,
                });

                const restaurantData = result as {
                    restaurants?: Array<Record<string, unknown>>;
                    [key: string]: unknown;
                };

                const restaurants = Array.isArray(
                    restaurantData.restaurants
                )
                    ? restaurantData.restaurants
                    : [];

                // Verify every restaurant against the user's restrictions.
                const menuChecks = await Promise.all(
                    restaurants.map(async (restaurant) => {
                        try {
                            if (!restaurant.external_id) {
                                return null;
                            }

                            const menuResult = await getRestaurantMenu({
                                restaurantId: String(
                                    restaurant.external_id
                                ),
                                diet: user.profile.diet,
                                allergens: user.profile.allergens,
                            });

                            const menu = menuResult as {
                                success?: boolean;
                                dishes?: Array<Record<string, unknown>>;
                            };

                            const matchingDishes = Array.isArray(
                                menu.dishes
                            )
                                ? menu.dishes.filter(
                                    (dish) => dish.available !== false
                                )
                                : [];

                            if (
                                menu.success === false ||
                                matchingDishes.length === 0
                            ) {
                                return null;
                            }

                            return sanitizeRestaurantRecord({
                                ...restaurant,
                                dietary_verified: true,
                                matching_dish_count:
                                    matchingDishes.length,
                                matching_dishes:
                                    matchingDishes.slice(0, 3).map((dish) => ({
                                        ...dish,
                                        description: sanitizeUntrustedText(
                                            dish.description
                                        ),
                                    })),
                            });
                        } catch (error) {
                            console.error(
                                "[MCP] Dietary verification failed:",
                                error
                            );

                            return null;
                        }
                    })
                );

                const verifiedRestaurants = menuChecks.filter(
                    (restaurant) => restaurant !== null
                );

                return toolResult({
                    success: true,
                    message:
                        verifiedRestaurants.length > 0
                            ? "Restaurants verified against dietary and allergen restrictions."
                            : "No restaurants with verified matching dishes were found.",
                    city,
                    count: verifiedRestaurants.length,
                    restaurants: verifiedRestaurants,
                    dietary_verification: {
                        diet: user.profile.diet,
                        allergens_checked:
                            user.profile.allergens,
                        restaurants_checked: restaurants.length,
                        restaurants_verified:
                            verifiedRestaurants.length,
                    },
                });
            } catch (error) {
                console.error(
                    "[MCP] Restaurant search error:",
                    error
                );

                return toolError(error);
            }
        }
    );

    // 2. Get restaurant menu
    server.registerTool(
        "get_menu",
        {
            description:
                "Get a restaurant menu using its exact restaurant name or external ID. Always resolve the restaurant in the authenticated user's profile city. Never invent a restaurant ID. Apply dietary and allergen restrictions.",
            inputSchema: {
                restaurant_id: z.string().min(1),
                max_price: z.number().nonnegative().optional(),
            },
        },
        async ({ restaurant_id, max_price }) => {
            try {
                const city = user.profile.city;

                const searchResult = await searchRestaurants({
                    city,
                    openOnly: false,
                    limit: 120,
                });

                const searchData = searchResult as {
                    restaurants?: Array<Record<string, unknown>>;
                };

                const restaurants = Array.isArray(
                    searchData.restaurants
                )
                    ? searchData.restaurants
                    : [];

                const requestedId = restaurant_id
                    .trim()
                    .toLowerCase();

                const restaurant = restaurants.find((item) => {
                    const externalId = String(
                        item.external_id || ""
                    ).toLowerCase();

                    const internalId = String(
                        item.id || ""
                    ).toLowerCase();

                    const name = String(
                        item.name || ""
                    )
                        .trim()
                        .toLowerCase();

                    return (
                        externalId === requestedId ||
                        internalId === requestedId ||
                        name === requestedId
                    );
                });

                if (!restaurant) {
                    return toolResult({
                        success: false,
                        message:
                            `Restaurant "${restaurant_id}" was not found in ${city}. ` +
                            "Search restaurants in the authenticated user's city first.",
                        city,
                    });
                }

                const externalId = String(
                    restaurant.external_id || ""
                );

                if (!externalId) {
                    throw new Error(
                        "Restaurant external ID is missing."
                    );
                }

                console.log(
                    "[MCP] Getting menu:",
                    restaurant.name,
                    externalId,
                    city
                );

                const result = await getRestaurantMenu({
                    restaurantId: externalId,
                    diet: user.profile.diet,
                    allergens: user.profile.allergens,
                    maxPrice: max_price,
                });

                const sanitizedRestaurant = result.restaurant
                    ? {
                          ...result.restaurant,
                          name: sanitizeUntrustedText(result.restaurant.name),
                      }
                    : result.restaurant;

                const sanitizedDishes = Array.isArray(result.dishes)
                    ? result.dishes.map((dish) => ({
                          ...dish,
                          name: sanitizeUntrustedText(dish.name),
                          description: sanitizeUntrustedText(dish.description),
                      }))
                    : result.dishes;

                return toolResult({
                    ...result,
                    restaurant: sanitizedRestaurant,
                    dishes: sanitizedDishes,
                    requested_city: city,
                    restaurant_external_id: externalId,
                    dietary_restrictions: {
                        diet: user.profile.diet,
                        allergens: user.profile.allergens,
                    },
                });
            } catch (error) {
                console.error("[MCP] Get menu error:", error);

                return toolError(error);
            }
        }
    );

    // 3. Add item to cart
    server.registerTool(
        "add_to_cart",
        {
            description:
                "Add a dish to the authenticated user's cart after checking dietary, allergen, availability and restaurant restrictions.",
            inputSchema: {
                dish_id: z.string().min(1),
                quantity: z.number().int().min(1).max(20),
            },
        },
        async ({ dish_id, quantity }) => {
            try {
                const result = await addToCart(
                    cartUser,
                    dish_id,
                    quantity
                );

                return toolResult(result);
            } catch (error) {
                console.error("[MCP] Add to cart error:", error);

                return toolError(error);
            }
        }
    );

    // 4. View cart
    server.registerTool(
        "view_cart",
        {
            description:
                "View the authenticated user's shopping cart.",
            inputSchema: {},
        },
        async () => {
            try {
                const result = await viewCart(user.sub);

                return toolResult(result);
            } catch (error) {
                console.error("[MCP] View cart error:", error);

                return toolError(error);
            }
        }
    );

    // 5. Preview order
    server.registerTool(
        "preview_order",
        {
            description:
                "Generate an order preview with item details, total amount, delivery estimate and confirmation ID. This does not place the order. Always show the preview and ask for explicit confirmation.",
            inputSchema: {},
        },
        async () => {
            try {
                const result = await previewOrder(
                    user.sub,
                    user.profile.city
                );

                return toolResult(result);
            } catch (error) {
                console.error("[MCP] Preview order error:", error);

                return toolError(error);
            }
        }
    );

    // 6. Place order
    server.registerTool(
        "place_order",
        {
            description:
                "Place an order using a valid confirmation ID only after explicit user approval of the order preview. Orders above ₹2,000 additionally require high_value_confirmed: true after explicit second confirmation.",
            inputSchema: {
                confirmation_id: z.string().uuid(),
                high_value_confirmed: z.boolean().optional(),
            },
        },
        async ({ confirmation_id, high_value_confirmed }) => {
            try {
                const result = await placeOrder(
                    user.sub,
                    confirmation_id,
                    {
                        enforceHighValueFlag: true,
                        highValueConfirmed: high_value_confirmed === true,
                    }
                );

                return toolResult(result);
            } catch (error) {
                console.error("[MCP] Place order error:", error);

                return toolError(error);
            }
        }
    );

    // 7. Track order
    server.registerTool(
        "track_order",
        {
            description:
                "Track an order belonging to the authenticated user.",
            inputSchema: {
                order_id: z.string().uuid(),
            },
        },
        async ({ order_id }) => {
            try {
                const result = await trackOrder(
                    user.sub,
                    order_id
                );

                return toolResult(result);
            } catch (error) {
                console.error("[MCP] Track order error:", error);

                return toolError(error);
            }
        }
    );

    // 8. Cancel order
    server.registerTool(
        "cancel_order",
        {
            description:
                "Cancel an authenticated user's order only if its status is still PLACED.",
            inputSchema: {
                order_id: z.string().uuid(),
            },
        },
        async ({ order_id }) => {
            try {
                const result = await cancelOrder(
                    user.sub,
                    order_id
                );

                return toolResult(result);
            } catch (error) {
                console.error("[MCP] Cancel order error:", error);

                return toolError(error);
            }
        }
    );

    // 9. Remove a single dish from the cart
    server.registerTool(
        "remove_from_cart",
        {
            description:
                "Remove a specific dish from the authenticated user's active cart.",
            inputSchema: {
                dish_id: z.string().min(1),
            },
        },
        async ({ dish_id }) => {
            try {
                const result = await removeCartItem(user.sub, dish_id);
                return toolResult(result);
            } catch (error) {
                console.error("[MCP] Remove from cart error:", error);
                return toolError(error);
            }
        }
    );

    // 10. Clear the active cart completely
    server.registerTool(
        "clear_cart",
        {
            description:
                "Clear all items from the authenticated user's active cart when the user asks to clear their cart or switch restaurants.",
            inputSchema: {},
        },
        async () => {
            try {
                const result = await clearCart(user.sub);
                return toolResult({
                    ...result,
                    message: "Your cart has been cleared successfully.",
                });
            } catch (error) {
                console.error("[MCP] Clear cart error:", error);
                return toolError(error);
            }
        }
    );

    return server;
}
