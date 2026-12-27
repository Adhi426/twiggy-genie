
import { NextRequest, NextResponse } from "next/server";
import { verifyAccessToken } from "../../../../src/lib/auth";

export async function GET(request: NextRequest) {
    const user = verifyAccessToken(request);

    if (!user) {
        return NextResponse.json(
            {
                success: false,
                message: "Unauthorized. Please provide a valid access token.",
            },
            { status: 401 }
        );
    }

    return NextResponse.json({
        success: true,
        message: "Authentication successful.",
        user_id: user.sub,
        profile: user.profile,
    });
}
