
import { NextRequest, NextResponse } from "next/server";
import { verifyAccessToken } from "../../../src/lib/auth";
import { getRestaurantMenu } from "../../../src/services/menu.service";

export async function GET(request: NextRequest) {
    try {
        const user = verifyAccessToken(request);

        if (!user) {
            return NextResponse.json(
                { success: false, message: "Unauthorized." },
                { status: 401 }
            );
        }

        const restaurantId = request.nextUrl.searchParams.get("restaurant_id");

        if (!restaurantId) {
            return NextResponse.json(
                { success: false, message: "restaurant_id is required." },
                { status: 400 }
            );
        }

        const result = await getRestaurantMenu({
            restaurantId,
            diet: user.profile.diet,
            allergens: user.profile.allergens,
        });

        return NextResponse.json(result);
    } catch (error) {
        console.error("Menu API error:", error);

        const message =
            error instanceof Error ? error.message : "Menu retrieval failed.";

        const status = message === "Restaurant not found." ? 404 : 500;

        return NextResponse.json(
            { success: false, message },
            { status }
        );
    }
}
