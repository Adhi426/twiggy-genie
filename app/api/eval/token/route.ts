
import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { randomUUID } from "crypto";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
const profileSchema = z.object({
    diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).default("veg"),
    allergens: z.array(z.string().trim().min(1)).default([]),
    city: z.string().trim().min(2).default("Bengaluru"),
    budget: z.number().positive().default(500),
});

export async function POST(request: NextRequest) {
    try {
        const secret = process.env.JWT_SECRET;

        if (!secret) {
            return NextResponse.json(
                { success: false, message: "JWT_SECRET is not configured." },
                { status: 500 }
            );
        }

        const body = await request.json();
        const rawProfile = body.profile ?? body;
        const result = profileSchema.safeParse(rawProfile);

        if (!result.success) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Invalid user profile.",
                    errors: result.error.issues,
                },
                { status: 400 }
            );
        }

        const profile = result.data;
        const supabase = createSupabaseAdminClient();

        // Create a real Supabase Auth user for evaluation.
        const uniqueId = randomUUID();

        const { data, error } = await supabase.auth.admin.createUser({
            email: `eval-${uniqueId}@twiggy-genie.local`,
            password: randomUUID(),
            email_confirm: true,
            user_metadata: {
                evaluation_user: true,
                city: profile.city,
            },
        });

        if (error || !data.user) {
            console.error("Evaluation user creation error:", error);

            return NextResponse.json(
                { success: false, message: "Unable to create evaluation user." },
                { status: 500 }
            );
        }

        // Use the actual Supabase Auth UUID.
        const userId = data.user.id;

        // Sync initial profile preferences so DB defaults (e.g. default city) match the issued token.
        await supabase.from("profiles").upsert(
            {
                id: userId,
                city: profile.city,
                diet: profile.diet,
                allergens: profile.allergens,
                default_budget: profile.budget,
                updated_at: new Date().toISOString(),
            },
            { onConflict: "id" }
        );

        const accessToken = jwt.sign(
            {
                sub: userId,
                profile,
                token_type: "eval",
            },
            secret,
            {
                expiresIn: "7d",
                issuer: "twiggy-genie",
                audience: "twiggy-genie",
            }
        );

        return NextResponse.json({
            success: true,
            message: "Evaluation token generated successfully.",
            token: accessToken,
            access_token: accessToken,
            token_type: "Bearer",
            expires_in: 604800,
            user_id: userId,
            profile,
        });
    } catch (error) {
        console.error("Evaluation token error:", error);

        return NextResponse.json(
            { success: false, message: "Unable to generate evaluation token." },
            { status: 500 }
        );
    }
}
