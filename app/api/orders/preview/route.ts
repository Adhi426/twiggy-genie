
import { NextRequest, NextResponse } from "next/server";
import { verifyAccessToken } from "../../../../src/lib/auth";
import { previewOrder } from "../../../../src/services/order.service";

export async function POST(request: NextRequest) {
    try {
        // Verify the evaluation token.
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

        // Generate the order preview.
        const result = await previewOrder(
            user.sub,
            user.profile.city
        );

        return NextResponse.json(result, { status: 200 });

    } catch (error) {
        console.error("Order preview API error:", error);

        const message =
            error instanceof Error
                ? error.message
                : "Unable to preview order.";

        return NextResponse.json(
            {
                success: false,
                message,
            },
            { status: 400 }
        );
    }
}
