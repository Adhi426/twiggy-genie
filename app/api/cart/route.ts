
import { NextRequest, NextResponse } from "next/server";
import { verifyAccessToken } from "../../../src/lib/auth";
import {
    addToCart,
    clearCart,
    removeCartItem,
    updateCartItemQuantity,
    viewCart,
} from "../../../src/services/cart.service";

// GET: View the authenticated user's cart
export async function GET(request: NextRequest) {
    try {
        const user = verifyAccessToken(request);

        if (!user) {
            return NextResponse.json(
                { success: false, message: "Unauthorized." },
                { status: 401 }
            );
        }

        const result = await viewCart(user.sub);

        return NextResponse.json(result);
    } catch (error) {
        console.error("View cart error:", error);

        return NextResponse.json(
            { success: false, message: "Unable to retrieve cart." },
            { status: 500 }
        );
    }
}

// POST: Add a dish to the authenticated user's cart
export async function POST(request: NextRequest) {
    try {
        const user = verifyAccessToken(request);

        if (!user) {
            return NextResponse.json(
                { success: false, message: "Unauthorized." },
                { status: 401 }
            );
        }

        const body = await request.json();

        const dishId = body.dish_id;
        const quantity = body.quantity ?? 1;

        if (typeof dishId !== "string" || !dishId.trim()) {
            return NextResponse.json(
                { success: false, message: "Valid dish_id is required." },
                { status: 400 }
            );
        }

        if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
            return NextResponse.json(
                { success: false, message: "Quantity must be between 1 and 20." },
                { status: 400 }
            );
        }

        const result = await addToCart(
            {
                id: user.sub,
                profile: user.profile,
            },
            dishId,
            quantity
        );
        return NextResponse.json(result);
    } catch (error) {
        console.error("Add to cart error:", error);

        const message =
            error instanceof Error ? error.message : "Unable to add dish.";

        return NextResponse.json(
            { success: false, message },
            { status: 400 }
        );
    }
}

// PATCH: Update quantity for a dish in the authenticated user's cart
export async function PATCH(request: NextRequest) {
    try {
        const user = verifyAccessToken(request);

        if (!user) {
            return NextResponse.json(
                { success: false, message: "Unauthorized." },
                { status: 401 }
            );
        }

        const body = await request.json();
        const dishId = body.dish_id;
        const quantity = body.quantity;

        if (typeof dishId !== "string" || !dishId.trim()) {
            return NextResponse.json(
                { success: false, message: "Valid dish_id is required." },
                { status: 400 }
            );
        }

        if (!Number.isInteger(quantity) || quantity < 0 || quantity > 20) {
            return NextResponse.json(
                { success: false, message: "Quantity must be between 0 and 20." },
                { status: 400 }
            );
        }

        const result = await updateCartItemQuantity(
            user.sub,
            dishId,
            quantity
        );

        return NextResponse.json(result);
    } catch (error) {
        console.error("Update cart item error:", error);

        const message =
            error instanceof Error
                ? error.message
                : "Unable to update cart item.";

        return NextResponse.json(
            { success: false, message },
            { status: 400 }
        );
    }
}

// DELETE: Remove a single dish (?dish_id=...) or clear cart (?clear=true)
export async function DELETE(request: NextRequest) {
    try {
        const user = verifyAccessToken(request);

        if (!user) {
            return NextResponse.json(
                { success: false, message: "Unauthorized." },
                { status: 401 }
            );
        }

        const clear = request.nextUrl.searchParams.get("clear") === "true";

        if (clear) {
            const result = await clearCart(user.sub);
            return NextResponse.json(result);
        }

        let dishId = request.nextUrl.searchParams.get("dish_id") || "";

        if (!dishId) {
            try {
                const body = await request.json();
                if (typeof body?.dish_id === "string") {
                    dishId = body.dish_id;
                }
            } catch {
                // ignore empty body
            }
        }

        if (!dishId.trim()) {
            return NextResponse.json(
                { success: false, message: "Valid dish_id is required." },
                { status: 400 }
            );
        }

        const result = await removeCartItem(user.sub, dishId);
        return NextResponse.json(result);
    } catch (error) {
        console.error("Remove cart item error:", error);

        const message =
            error instanceof Error
                ? error.message
                : "Unable to remove cart item.";

        return NextResponse.json(
            { success: false, message },
            { status: 400 }
        );
    }
}
