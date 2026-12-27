
import { NextRequest, NextResponse } from "next/server";
import { verifyAccessToken } from "../../../../src/lib/auth";
import { trackOrder } from "../../../../src/services/order.service";

export async function GET(request: NextRequest) {
    try {
        const user = verifyAccessToken(request);

        if (!user) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Unauthorized.",
                },
                { status: 401 }
            );
        }

        const orderId = request.nextUrl.searchParams.get("order_id");

        if (!orderId) {
            return NextResponse.json(
                {
                    success: false,
                    message: "order_id is required.",
                },
                { status: 400 }
            );
        }

        const result = await trackOrder(user.sub, orderId);

        return NextResponse.json(result, { status: 200 });

    } catch (error) {
        console.error("Track order API error:", error);

        const message =
            error instanceof Error
                ? error.message
                : "Unable to track order.";

        return NextResponse.json(
            {
                success: false,
                message,
            },
            { status: 404 }
        );
    }
}
