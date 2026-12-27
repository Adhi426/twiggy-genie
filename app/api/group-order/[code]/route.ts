import { NextRequest, NextResponse } from "next/server";
import { getGroupOrder } from "../../../../src/lib/group-order-store";
import { createSupabaseAdminClient } from "../../../../src/lib/supabase/admin";

export async function GET(
    _request: NextRequest,
    context: { params: Promise<{ code: string }> }
) {
    try {
        const { code } = await context.params;
        const session = getGroupOrder(code);

        if (!session) {
            return NextResponse.json(
                {
                    success: false,
                    message: "This group order link has expired or does not exist.",
                },
                { status: 404 }
            );
        }

        const supabase = createSupabaseAdminClient();
        const { data: restaurant } = await supabase
            .from("restaurants")
            .select("id, external_id, name, city, cuisine, rating, is_open")
            .eq("external_id", session.restaurant_external_id)
            .maybeSingle();

        let menu: Array<{
            id: string;
            external_id: string;
            name: string;
            price: number;
            diet_type: string;
            jain_friendly: boolean;
            rating: number | null;
        }> = [];

        if (restaurant?.id) {
            const { data: dishes } = await supabase
                .from("dishes")
                .select("id, external_id, name, price, diet_type, jain_friendly, rating")
                .eq("restaurant_id", restaurant.id)
                .eq("available", true)
                .order("rating", { ascending: false })
                .limit(30);
            menu = (dishes ?? []).map((d) => ({
                ...d,
                price: Number(d.price),
            }));
        }

        const total = session.items.reduce(
            (sum, it) => sum + Number(it.unit_price) * it.quantity,
            0
        );

        return NextResponse.json({
            success: true,
            group_order: {
                code: session.code,
                host_name: session.host_name,
                city: session.city,
                restaurant_external_id: session.restaurant_external_id,
                restaurant_name: session.restaurant_name,
                expires_at: session.expires_at,
                items: session.items,
                item_count: session.items.reduce((s, it) => s + it.quantity, 0),
                total,
            },
            restaurant,
            menu,
        });
    } catch (error) {
        console.error("Get group order error:", error);
        return NextResponse.json(
            { success: false, message: "Unable to load group order." },
            { status: 500 }
        );
    }
}
