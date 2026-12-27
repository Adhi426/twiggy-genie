import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { verifyAccessToken } from "../../../src/lib/auth";
import { createSupabaseAdminClient } from "../../../src/lib/supabase/admin";

const SUPPORTED_CITIES = [
    "Bengaluru",
    "Mumbai",
    "Delhi",
    "Hyderabad",
    "Chennai",
    "Pune",
] as const;

const updateProfileSchema = z.object({
    full_name: z.string().trim().max(100).optional(),
    phone: z.string().trim().max(30).optional(),
    address: z.string().trim().max(300).optional(),
    city: z.enum(SUPPORTED_CITIES),
    diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]),
    allergens: z.array(z.string().trim().min(1).max(40)).max(20),
    budget: z.number().positive().max(100000),
});

export async function GET(request: NextRequest) {
    try {
        const user = verifyAccessToken(request);

        if (!user) {
            return NextResponse.json(
                { success: false, message: "Unauthorized." },
                { status: 401 }
            );
        }

        const supabase = createSupabaseAdminClient();

        const [{ data: row }, { data: authUser }] = await Promise.all([
            supabase
                .from("profiles")
                .select("id, full_name, phone, address, city, diet, allergens, default_budget, updated_at")
                .eq("id", user.sub)
                .maybeSingle(),
            supabase.auth.admin.getUserById(user.sub),
        ]);

        return NextResponse.json({
            success: true,
            profile: {
                user_id: user.sub,
                full_name: row?.full_name ?? "",
                email: authUser?.user?.email ?? "",
                phone: row?.phone ?? "",
                address: row?.address ?? "",
                city:
                    row?.city &&
                    (SUPPORTED_CITIES as readonly string[]).includes(row.city)
                        ? row.city
                        : user.profile.city,
                diet: (row?.diet as "veg" | "jain" | "eggetarian" | "nonveg") || user.profile.diet,
                allergens: Array.isArray(row?.allergens)
                    ? row.allergens
                    : user.profile.allergens,
                budget: Number(row?.default_budget ?? user.profile.budget) || 500,
                updated_at: row?.updated_at ?? null,
            },
        });
    } catch (error) {
        console.error("Get profile error:", error);
        return NextResponse.json(
            { success: false, message: "Unable to load profile." },
            { status: 500 }
        );
    }
}

export async function PUT(request: NextRequest) {
    try {
        const user = verifyAccessToken(request);

        if (!user) {
            return NextResponse.json(
                { success: false, message: "Unauthorized." },
                { status: 401 }
            );
        }

        const secret = process.env.JWT_SECRET;
        if (!secret) {
            return NextResponse.json(
                { success: false, message: "JWT_SECRET is not configured." },
                { status: 500 }
            );
        }

        const body = await request.json();
        const parsed = updateProfileSchema.safeParse(body);

        if (!parsed.success) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Invalid profile details.",
                    errors: parsed.error.issues,
                },
                { status: 400 }
            );
        }

        const data = parsed.data;
        const normalizedAllergens = Array.from(
            new Set(data.allergens.map((a) => a.trim().toLowerCase()).filter(Boolean))
        );

        const supabase = createSupabaseAdminClient();

        const { data: savedRow, error: saveError } = await supabase
            .from("profiles")
            .upsert(
                {
                    id: user.sub,
                    full_name: data.full_name ?? "",
                    phone: data.phone ?? "",
                    address: data.address ?? "",
                    city: data.city,
                    diet: data.diet,
                    allergens: normalizedAllergens,
                    default_budget: data.budget,
                    updated_at: new Date().toISOString(),
                },
                { onConflict: "id" }
            )
            .select("id, full_name, phone, address, city, diet, allergens, default_budget, updated_at")
            .single();

        if (saveError) {
            console.error("Save profile error:", saveError);
            return NextResponse.json(
                {
                    success: false,
                    message: `Unable to save profile: ${saveError.message}`,
                },
                { status: 500 }
            );
        }

        const tokenProfile = {
            diet: data.diet,
            allergens: normalizedAllergens,
            city: data.city,
            budget: data.budget,
        };

        // Re-sign JWT keeping the exact same user UUID (sub) so cart & orders persist.
        const refreshedToken = jwt.sign(
            {
                sub: user.sub,
                profile: tokenProfile,
                token_type: "eval",
            },
            secret,
            {
                expiresIn: "7d",
                issuer: "twiggy-genie",
                audience: "twiggy-genie",
            }
        );

        const { data: authUser } = await supabase.auth.admin.getUserById(user.sub);

        return NextResponse.json({
            success: true,
            message: "Profile updated successfully.",
            access_token: refreshedToken,
            profile: {
                user_id: user.sub,
                full_name: savedRow?.full_name ?? "",
                email: authUser?.user?.email ?? "",
                phone: savedRow?.phone ?? "",
                address: savedRow?.address ?? "",
                city: savedRow?.city ?? data.city,
                diet: savedRow?.diet ?? data.diet,
                allergens: savedRow?.allergens ?? normalizedAllergens,
                budget: Number(savedRow?.default_budget ?? data.budget),
                updated_at: savedRow?.updated_at ?? null,
            },
        });
    } catch (error) {
        console.error("Update profile error:", error);
        return NextResponse.json(
            { success: false, message: "Unable to update profile." },
            { status: 500 }
        );
    }
}
