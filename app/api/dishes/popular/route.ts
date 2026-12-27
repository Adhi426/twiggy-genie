import { NextRequest, NextResponse } from "next/server";
import { verifyAccessToken } from "../../../../src/lib/auth";
import { getPopularDishes } from "../../../../src/services/menu.service";

export async function GET(request: NextRequest) {
    try {
        const user = verifyAccessToken(request);

        if (!user) {
            return NextResponse.json(
                { success: false, message: "Unauthorized." },
                { status: 401 }
            );
        }

        const limit = Number(request.nextUrl.searchParams.get("limit") || 8);

        const result = await getPopularDishes({
            city: user.profile.city,
            diet: user.profile.diet,
            allergens: user.profile.allergens,
            limit: Number.isFinite(limit) && limit > 0 ? limit : 8,
        });

        return NextResponse.json(result);
    } catch (error) {
        console.error("Popular dishes API error:", error);
        return NextResponse.json(
            { success: false, message: "Unable to retrieve popular dishes." },
            { status: 500 }
        );
    }
}
