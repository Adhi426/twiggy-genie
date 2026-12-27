import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { createSupabaseAdminClient } from "../../../../src/lib/supabase/admin";

const SUPPORTED_CITIES = [
    "Bengaluru",
    "Mumbai",
    "Delhi",
    "Hyderabad",
    "Chennai",
    "Pune",
] as const;

const authSchema = z.object({
    mode: z.enum(["signin", "signup"]),
    email: z.string().trim().email(),
    password: z.string().min(6).max(128),
    full_name: z.string().trim().max(100).optional(),
    city: z.enum(SUPPORTED_CITIES).optional(),
    diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional(),
});

function createPublicAuthClient() {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey =
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseKey) {
        throw new Error("Supabase auth environment variables are missing.");
    }

    return createClient(supabaseUrl, supabaseKey, {
        auth: {
            autoRefreshToken: false,
            persistSession: false,
        },
    });
}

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
        const parsed = authSchema.safeParse(body);

        if (!parsed.success) {
            return NextResponse.json(
                {
                    success: false,
                    message:
                        parsed.error.issues[0]?.message ||
                        "Please provide a valid email and password (min 6 characters).",
                },
                { status: 400 }
            );
        }

        const { mode, email, password, full_name, city, diet } = parsed.data;
        const admin = createSupabaseAdminClient();

        let userId: string;
        let userEmail: string;

        if (mode === "signup") {
            const { data, error } = await admin.auth.admin.createUser({
                email,
                password,
                email_confirm: true,
                user_metadata: {
                    full_name: full_name || "",
                    city: city || "Bengaluru",
                },
            });

            if (error || !data.user) {
                const msg = error?.message || "Unable to create account.";
                return NextResponse.json(
                    { success: false, message: msg },
                    { status: msg.toLowerCase().includes("already") ? 409 : 400 }
                );
            }

            userId = data.user.id;
            userEmail = data.user.email || email;

            await admin.from("profiles").upsert(
                {
                    id: userId,
                    full_name: full_name || "",
                    city: city || "Bengaluru",
                    diet: diet || "veg",
                    allergens: [],
                    default_budget: 500,
                    updated_at: new Date().toISOString(),
                },
                { onConflict: "id" }
            );
        } else {
            const publicClient = createPublicAuthClient();
            const { data, error } = await publicClient.auth.signInWithPassword({
                email,
                password,
            });

            if (error || !data.user) {
                return NextResponse.json(
                    {
                        success: false,
                        message: "Invalid email or password.",
                    },
                    { status: 401 }
                );
            }

            userId = data.user.id;
            userEmail = data.user.email || email;
        }

        const { data: row } = await admin
            .from("profiles")
            .select("full_name, phone, address, city, diet, allergens, default_budget")
            .eq("id", userId)
            .maybeSingle();

        const resolvedCity =
            row?.city && (SUPPORTED_CITIES as readonly string[]).includes(row.city)
                ? (row.city as (typeof SUPPORTED_CITIES)[number])
                : city || "Bengaluru";

        const resolvedDiet =
            row?.diet &&
            ["veg", "jain", "eggetarian", "nonveg"].includes(row.diet)
                ? (row.diet as "veg" | "jain" | "eggetarian" | "nonveg")
                : diet || "veg";

        const resolvedAllergens = Array.isArray(row?.allergens)
            ? row.allergens.map(String)
            : [];

        const resolvedBudget = Number(row?.default_budget) || 500;

        const tokenProfile = {
            diet: resolvedDiet,
            allergens: resolvedAllergens,
            city: resolvedCity,
            budget: resolvedBudget,
        };

        const accessToken = jwt.sign(
            {
                sub: userId,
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

        return NextResponse.json({
            success: true,
            message:
                mode === "signup"
                    ? "Account created! Welcome to Twiggy Genie."
                    : "Signed in successfully!",
            access_token: accessToken,
            profile: {
                user_id: userId,
                full_name: row?.full_name || full_name || "",
                email: userEmail,
                phone: row?.phone || "",
                address: row?.address || "",
                city: resolvedCity,
                diet: resolvedDiet,
                allergens: resolvedAllergens,
                budget: resolvedBudget,
            },
        });
    } catch (error) {
        console.error("Auth session error:", error);
        return NextResponse.json(
            { success: false, message: "Authentication failed." },
            { status: 500 }
        );
    }
}
