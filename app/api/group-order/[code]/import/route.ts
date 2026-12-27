import { NextRequest, NextResponse } from "next/server";
import { verifyAccessToken } from "../../../../../src/lib/auth";
import { getGroupOrder } from "../../../../../src/lib/group-order-store";
import { addToCart, clearCart } from "../../../../../src/services/cart.service";

export async function POST(
    request: NextRequest,
    context: { params: Promise<{ code: string }> }
) {
    try {
        const user = verifyAccessToken(request);
        if (!user) {
            return NextResponse.json(
                { success: false, message: "Unauthorized." },
                { status: 401 }
            );
        }

        const { code } = await context.params;
        const session = getGroupOrder(code);
        if (!session) {
            return NextResponse.json(
                { success: false, message: "Group order not found or expired." },
                { status: 404 }
            );
        }

        if (session.items.length === 0) {
            return NextResponse.json(
                { success: false, message: "No items in this group order yet." },
                { status: 400 }
            );
        }

        // Aggregate identical dishes across friends
        const qtyByDish = new Map<string, number>();
        for (const item of session.items) {
            qtyByDish.set(
                item.dish_id,
                Math.min(20, (qtyByDish.get(item.dish_id) ?? 0) + item.quantity)
            );
        }

        await clearCart(user.sub);

        const skipped: string[] = [];
        let importedCount = 0;

        for (const [dishId, quantity] of qtyByDish.entries()) {
            try {
                await addToCart({ id: user.sub, profile: user.profile }, dishId, quantity);
                importedCount++;
            } catch (err) {
                skipped.push(
                    `${dishId}: ${err instanceof Error ? err.message : "blocked by guardrail"}`
                );
            }
        }

        if (importedCount === 0) {
            return NextResponse.json(
                {
                    success: false,
                    message:
                        "None of the group items match your dietary/allergen profile.",
                    skipped,
                },
                { status: 400 }
            );
        }

        return NextResponse.json({
            success: true,
            message: `Imported ${importedCount} dish${importedCount === 1 ? "" : "es"} from group ${session.code} into your cart!`,
            imported_count: importedCount,
            skipped,
        });
    } catch (error) {
        console.error("Import group order error:", error);
        return NextResponse.json(
            { success: false, message: "Unable to import group order." },
            { status: 500 }
        );
    }
}
