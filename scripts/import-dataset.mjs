
import nextEnv from "@next/env";
const { loadEnvConfig } = nextEnv;
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";

loadEnvConfig(process.cwd());

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceKey) {
    throw new Error(
        "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local"
    );
}

const supabase = createClient(supabaseUrl, serviceKey, {
    auth: {
        autoRefreshToken: false,
        persistSession: false,
    },
});

const datasetPath = "D:/projects/twiggy_genie_v1";

function readJSON(filename) {
    const fullPath = path.join(datasetPath, filename);

    if (!fs.existsSync(fullPath)) {
        throw new Error(`Dataset file not found: ${fullPath}`);
    }

    return JSON.parse(fs.readFileSync(fullPath, "utf8"));
}

async function upsertInBatches(table, records) {
    const batchSize = 250;

    for (let i = 0; i < records.length; i += batchSize) {
        const batch = records.slice(i, i + batchSize);

        const { error } = await supabase
            .from(table)
            .upsert(batch, { onConflict: "external_id" });

        if (error) {
            throw new Error(
                `Failed importing ${table}, batch ${i / batchSize + 1}: ${error.message}`
            );
        }

        console.log(
            `${table}: ${Math.min(i + batch.length, records.length)}/${records.length}`
        );
    }
}

async function main() {
    console.log("Starting Twiggy Genie dataset import...");

    const restaurantsData = readJSON("restaurants.json");
    const dishesData = readJSON("dishes.json");

    if (restaurantsData.length !== 120) {
        throw new Error("Expected exactly 120 restaurants.");
    }

    if (dishesData.length !== 3000) {
        throw new Error("Expected exactly 3000 dishes.");
    }

    // Convert restaurant dataset fields to Supabase columns.
    const restaurants = restaurantsData.map((r) => ({
        external_id: r.id,
        name: r.name,
        description: r.description ?? "",
        cuisine: [r.cuisine],
        city: r.city,
        address: "",
        latitude: r.lat,
        longitude: r.lng,
        rating: r.rating,
        is_open: r.is_open,
        open_hours: r.open_hours,
        price_band: r.price_band,
    }));

    console.log("Importing restaurants...");
    await upsertInBatches("restaurants", restaurants);

    // Fetch database UUIDs using original restaurant IDs.
    const restaurantIdMap = new Map();

    const { data: savedRestaurants, error: restaurantError } =
        await supabase
            .from("restaurants")
            .select("id, external_id");

    if (restaurantError) {
        throw restaurantError;
    }

    for (const restaurant of savedRestaurants) {
        restaurantIdMap.set(restaurant.external_id, restaurant.id);
    }

    // Convert dish dataset fields and link restaurant UUIDs.
    const dishes = dishesData.map((d) => {
        const restaurantUUID = restaurantIdMap.get(d.restaurant_id);

        if (!restaurantUUID) {
            throw new Error(
                `Restaurant ${d.restaurant_id} not found for dish ${d.id}`
            );
        }

        return {
            external_id: d.id,
            restaurant_id: restaurantUUID,
            name: d.name,
            description: "",
            price: d.price,
            diet_type: d.veg_type,
            is_vegetarian: d.veg_type === "veg",
            jain_friendly: d.jain_friendly,
            spice_level: d.spice_level,
            allergens: d.allergens ?? [],
            prep_time: d.prep_minutes,
            rating: d.rating,
            available: true,
        };
    });

    console.log("Importing dishes...");
    await upsertInBatches("dishes", dishes);

    // Verify final record counts.
    const { count: restaurantCount, error: countRestaurantError } =
        await supabase
            .from("restaurants")
            .select("*", { count: "exact", head: true });

    const { count: dishCount, error: countDishError } =
        await supabase
            .from("dishes")
            .select("*", { count: "exact", head: true });

    if (countRestaurantError) throw countRestaurantError;
    if (countDishError) throw countDishError;

    console.log("\n========== IMPORT SUMMARY ==========");
    console.log("Restaurants:", restaurantCount);
    console.log("Dishes:", dishCount);
    console.log("====================================");

    if (restaurantCount !== 120 || dishCount !== 3000) {
        throw new Error("Import verification failed.");
    }

    console.log("SUCCESS: Twiggy Genie dataset imported!");
}

main().catch((error) => {
    console.error("\nIMPORT FAILED:", error.message);
    process.exit(1);
});
