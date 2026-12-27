
import { NextRequest, NextResponse } from "next/server";
import { verifyAccessToken } from "../../../src/lib/auth";
import { searchRestaurants } from "../../../src/services/restaurant.service";

export async function GET(request: NextRequest) {
    try {
        const user = verifyAccessToken(request);

        if (!user) {
            return NextResponse.json(
                { success: false, message: "Unauthorized." },
                { status: 401 }
            );
        }

        const params = request.nextUrl.searchParams;

        const result = await searchRestaurants({
            city: user.profile.city,
            cuisine: params.get("cuisine") || undefined,
            openOnly: params.get("openOnly") === "true",
            limit: Number(params.get("limit") || 20),
        });

        return NextResponse.json(result);
    } catch (error) {
        console.error("Restaurant API error:", error);

        return NextResponse.json(
            { success: false, message: "Restaurant search failed." },
            { status: 500 }
        );
    }
}
