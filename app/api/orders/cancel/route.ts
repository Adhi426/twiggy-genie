
import { NextRequest, NextResponse } from "next/server";
import { verifyAccessToken } from "../../../../src/lib/auth";
import { cancelOrder } from "../../../../src/services/order.service";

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
        const orderId = body.order_id;

        if (typeof orderId !== "string" || !orderId.trim()) {
            return NextResponse.json(
                { success: false, message: "Valid order_id is required." },
                { status: 400 }
            );
        }

        const result = await cancelOrder(user.sub, orderId);

        return NextResponse.json(result, { status: 200 });

    } catch (error) {
        console.error("Cancel order API error:", error);

        const message =
            error instanceof Error
                ? error.message
                : "Unable to cancel order.";

        const status = message === "Order not found." ? 404 : 400;

        return NextResponse.json(
            { success: false, message },
            { status }
        );
    }
}
