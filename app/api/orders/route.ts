import { NextRequest, NextResponse } from "next/server";
import { verifyAccessToken } from "../../../src/lib/auth";
import { listOrders } from "../../../src/services/order.service";

export async function GET(request: NextRequest) {
    try {
        const user = verifyAccessToken(request);

        if (!user) {
            return NextResponse.json(
                { success: false, message: "Unauthorized." },
                { status: 401 }
            );
        }

        const result = await listOrders(user.sub);
        return NextResponse.json(result, { status: 200 });
    } catch (error) {
        console.error("List orders API error:", error);

        const message =
            error instanceof Error
                ? error.message
                : "Unable to retrieve orders.";

        return NextResponse.json(
            { success: false, message },
            { status: 500 }
        );
    }
}
