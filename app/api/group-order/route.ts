import { NextRequest, NextResponse } from "next/server";
import { verifyAccessToken } from "../../../src/lib/auth";
import { createSupabaseAdminClient } from "../../../src/lib/supabase/admin";
import { createGroupOrder } from "../../../src/lib/group-order-store";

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
        const requestedRestId =
            typeof body.restaurant_external_id === "string"
                ? body.restaurant_external_id.trim()
                : "";
        const hostName =
            typeof body.host_name === "string" && body.host_name.trim()
                ? body.host_name.trim().slice(0, 60)
                : "Host";

        const supabase = createSupabaseAdminClient();

        if (!requestedRestId) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Please select a restaurant for your group order.",
                },
                { status: 400 }
            );
        }

        const { data: restaurant } = await supabase
            .from("restaurants")
            .select("external_id, name, city, is_open")
            .eq("external_id", requestedRestId)
            .maybeSingle();

        if (!restaurant) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Selected restaurant was not found.",
                },
                { status: 404 }
            );
        }

        if (!restaurant.is_open) {
            return NextResponse.json(
                {
                    success: false,
                    message:
                        "This restaurant is currently closed and cannot accept group orders.",
                },
                { status: 400 }
            );
        }

        const session = createGroupOrder({
            host_user_id: user.sub,
            host_name: hostName,
            city: restaurant.city,
            restaurant_external_id: restaurant.external_id,
            restaurant_name: restaurant.name,
        });

        const origin = new URL(request.url).origin;

        return NextResponse.json({
            success: true,
            code: session.code,
            share_url: `${origin}/group/${session.code}`,
            group_order: {
                code: session.code,
                host_name: session.host_name,
                city: session.city,
                restaurant_external_id: session.restaurant_external_id,
                restaurant_name: session.restaurant_name,
                expires_at: session.expires_at,
                items: session.items,
                total: 0,
            },
        });
    } catch (error) {
        console.error("Create group order error:", error);
        return NextResponse.json(
            { success: false, message: "Unable to create group order." },
            { status: 500 }
        );
    }
}
