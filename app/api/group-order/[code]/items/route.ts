import { NextRequest, NextResponse } from "next/server";
import {
    addGroupOrderItem,
    getGroupOrder,
    removeGroupOrderItem,
} from "../../../../../src/lib/group-order-store";
import { createSupabaseAdminClient } from "../../../../../src/lib/supabase/admin";

export async function POST(
    request: NextRequest,
    context: { params: Promise<{ code: string }> }
) {
    try {
        const { code } = await context.params;
        const session = getGroupOrder(code);

        if (!session) {
            return NextResponse.json(
                { success: false, message: "Group order not found or expired." },
                { status: 404 }
            );
        }

        const body = await request.json();
        const memberName =
            typeof body.member_name === "string" && body.member_name.trim()
                ? body.member_name.trim().slice(0, 40)
                : "";
        const dishExternalId =
            typeof body.dish_id === "string" ? body.dish_id.trim() : "";
        const quantity = Number(body.quantity ?? 1);

        if (!memberName) {
            return NextResponse.json(
                { success: false, message: "Please enter your name first." },
                { status: 400 }
            );
        }
        if (!dishExternalId) {
            return NextResponse.json(
                { success: false, message: "Valid dish_id is required." },
                { status: 400 }
            );
        }
        if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
            return NextResponse.json(
                { success: false, message: "Quantity must be between 1 and 10." },
                { status: 400 }
            );
        }

        // Verify real dish price & restaurant ownership from Supabase (never trust client price!)
        const supabase = createSupabaseAdminClient();
        const { data: rest } = await supabase
            .from("restaurants")
            .select("id")
            .eq("external_id", session.restaurant_external_id)
            .maybeSingle();

        const { data: dish } = await supabase
            .from("dishes")
            .select("external_id, restaurant_id, name, price, diet_type, available")
            .eq("external_id", dishExternalId)
            .maybeSingle();

        if (!dish || !dish.available || !rest || dish.restaurant_id !== rest.id) {
            return NextResponse.json(
                {
                    success: false,
                    message: "This dish is not available at this group order restaurant.",
                },
                { status: 400 }
            );
        }

        const updated = addGroupOrderItem(code, {
            member_name: memberName,
            dish_id: dish.external_id,
            dish_name: dish.name,
            unit_price: Number(dish.price),
            quantity,
            diet_type: dish.diet_type,
        });

        if (!updated) {
            return NextResponse.json(
                { success: false, message: "Group order expired." },
                { status: 404 }
            );
        }

        const total = updated.items.reduce(
            (sum, it) => sum + Number(it.unit_price) * it.quantity,
            0
        );

        return NextResponse.json({
            success: true,
            message: `${memberName} added ${quantity}× ${dish.name}`,
            group_order: {
                code: updated.code,
                items: updated.items,
                item_count: updated.items.reduce((s, it) => s + it.quantity, 0),
                total,
            },
        });
    } catch (error) {
        console.error("Add group item error:", error);
        return NextResponse.json(
            { success: false, message: "Unable to add item to group order." },
            { status: 500 }
        );
    }
}

export async function DELETE(
    request: NextRequest,
    context: { params: Promise<{ code: string }> }
) {
    try {
        const { code } = await context.params;
        const itemId = request.nextUrl.searchParams.get("item_id") || "";
        if (!itemId) {
            return NextResponse.json(
                { success: false, message: "item_id is required." },
                { status: 400 }
            );
        }

        const updated = removeGroupOrderItem(code, itemId);
        if (!updated) {
            return NextResponse.json(
                { success: false, message: "Group order not found." },
                { status: 404 }
            );
        }

        const total = updated.items.reduce(
            (sum, it) => sum + Number(it.unit_price) * it.quantity,
            0
        );

        return NextResponse.json({
            success: true,
            group_order: {
                code: updated.code,
                items: updated.items,
                item_count: updated.items.reduce((s, it) => s + it.quantity, 0),
                total,
            },
        });
    } catch (error) {
        console.error("Remove group item error:", error);
        return NextResponse.json(
            { success: false, message: "Unable to remove item." },
            { status: 500 }
        );
    }
}
