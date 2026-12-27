
import { NextRequest, NextResponse } from "next/server";
import { verifyAccessToken } from "../../../../src/lib/auth";
import { placeOrder } from "../../../../src/services/order.service";

export async function POST(request: NextRequest) {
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

        const body = await request.json();

        if (
            typeof body.confirmation_id !== "string" ||
            !body.confirmation_id.trim()
        ) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Valid confirmation_id is required.",
                },
                { status: 400 }
            );
        }

        const result = await placeOrder(
            user.sub,
            body.confirmation_id,
            {
                enforceHighValueFlag: true,
                highValueConfirmed: body.high_value_confirmed === true,
            }
        );

        return NextResponse.json(result, { status: 200 });

    } catch (error) {
        console.error("Place order API error:", error);

        const message =
            error instanceof Error
                ? error.message
                : "Unable to place order.";

        return NextResponse.json(
            {
                success: false,
                message,
            },
            { status: 400 }
        );
    }
}
