import { createSupabaseServerClient } from "../lib/supabase/server";

export async function searchRestaurants(options: {
    city: string;
    cuisine?: string;
    openOnly?: boolean;
    limit?: number;
}) {
    const supabase = await createSupabaseServerClient();

    if (!options.city.trim()) {
        throw new Error("City is required.");
    }

    let query = supabase
        .from("restaurants")
        .select(
            "id, external_id, name, description, cuisine, city, address, rating, is_open, open_hours, price_band"
        )
        .ilike("city", options.city.trim())
        .order("rating", { ascending: false })
        .limit(Math.min(options.limit ?? 20, 100));

    if (options.cuisine) {
        query = query.contains("cuisine", [options.cuisine]);
    }

    if (options.openOnly) {
        query = query.eq("is_open", true);
    }

    const { data, error } = await query;

    if (error) {
        throw new Error(`Restaurant search failed: ${error.message}`);
    }

    return {
        success: true,
        count: data.length,
        restaurants: data,
    };
}