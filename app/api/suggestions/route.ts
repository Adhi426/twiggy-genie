import { NextRequest, NextResponse } from "next/server";
import { verifyAccessToken } from "../../../src/lib/auth";
import { getPopularDishes } from "../../../src/services/menu.service";

const CITY_COORDS: Record<string, { lat: number; lon: number }> = {
    Bengaluru: { lat: 12.9716, lon: 77.5946 },
    Mumbai: { lat: 19.076, lon: 72.8777 },
    Delhi: { lat: 28.6139, lon: 77.209 },
    Hyderabad: { lat: 17.385, lon: 78.4867 },
    Chennai: { lat: 13.0827, lon: 80.2707 },
    Pune: { lat: 18.5204, lon: 73.8567 },
};

function getTimeOfDayContext() {
    // Use Asia/Kolkata IST hour so recommendations match Indian meal times accurately
    const istHour = Number(
        new Intl.DateTimeFormat("en-IN", {
            hour: "numeric",
            hour12: false,
            timeZone: "Asia/Kolkata",
        }).format(new Date())
    );

    if (istHour >= 5 && istHour < 11) {
        return {
            period: "Morning",
            headline: "Good morning! Crisp South Indian starts",
            mood: "Idli, Dosa & Upma to fuel your day",
            keywords: ["dosa", "idli", "vada", "upma", "paratha"],
        };
    }
    if (istHour >= 11 && istHour < 16) {
        return {
            period: "Lunch",
            headline: "Lunchtime picks, hot & hearty",
            mood: "Filling biryanis, bowls & thalis ready now",
            keywords: ["biryani", "thali", "dal", "paneer", "rice", "curry"],
        };
    }
    if (istHour >= 16 && istHour < 19) {
        return {
            period: "Evening",
            headline: "Evening chai-time cravings",
            mood: "Crispy street food, chaat & sweet bites",
            keywords: ["pani puri", "pav bhaji", "vada", "bhel", "dabeli", "roll", "brownie"],
        };
    }
    if (istHour >= 19 && istHour < 23) {
        return {
            period: "Dinner",
            headline: "Dinner favorites for tonight",
            mood: "Rich curries, wok noodles & aromatic biryani",
            keywords: ["biryani", "noodles", "butter", "paneer", "manchurian", "rogan"],
        };
    }
    return {
        period: "Late Night",
        headline: "Late-night comfort cravings",
        mood: "Warm, comforting favorites delivered fast",
        keywords: ["biryani", "noodles", "pav bhaji", "brownie", "roll", "fried rice"],
    };
}

function interpretWmoCode(code: number): { label: string; isRainy: boolean; icon: string } {
    if (code >= 51 && code <= 99) return { label: "Rainy", isRainy: true, icon: "rain" };
    if (code >= 1 && code <= 3) return { label: "Cloudy", isRainy: false, icon: "cloud" };
    if (code >= 45 && code <= 48) return { label: "Misty", isRainy: false, icon: "cloud" };
    return { label: "Clear", isRainy: false, icon: "sun" };
}

export async function GET(request: NextRequest) {
    try {
        const user = verifyAccessToken(request);
        if (!user) {
            return NextResponse.json(
                { success: false, message: "Unauthorized." },
                { status: 401 }
            );
        }

        const city = user.profile.city;
        const timeCtx = getTimeOfDayContext();

        // Fetch live weather from Open-Meteo (free, zero API key required) with fast timeout
        let weather: {
            temp_c: number;
            condition: string;
            icon: string;
            is_rainy: boolean;
            source: "live" | "fallback";
        } | null = null;

        const coords = CITY_COORDS[city] || CITY_COORDS.Bengaluru;
        try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 2800);
            const res = await fetch(
                `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}&current=temperature_2m,weather_code`,
                { signal: controller.signal, cache: "no-store" }
            );
            clearTimeout(timer);

            if (res.ok) {
                const json = (await res.json()) as {
                    current?: { temperature_2m?: number; weather_code?: number };
                };
                if (typeof json.current?.temperature_2m === "number") {
                    const info = interpretWmoCode(Number(json.current.weather_code ?? 0));
                    weather = {
                        temp_c: Math.round(json.current.temperature_2m),
                        condition: info.label,
                        icon: info.icon,
                        is_rainy: info.isRainy,
                        source: "live",
                    };
                }
            }
        } catch {
            // Gracefully fall back to time-of-day suggestions if weather API is unreachable
        }

        const popular = await getPopularDishes({
            city,
            diet: user.profile.diet,
            allergens: user.profile.allergens,
            limit: 16,
        });

        const preferredKeywords = weather?.is_rainy
            ? ["dosa", "vada", "pav bhaji", "noodles", "manchurian", "biryani", "gulab jamun"]
            : weather && weather.temp_c >= 30
              ? ["salad", "custard", "rasmalai", "quinoa", "sprouts", "idli", "lemon rice"]
              : timeCtx.keywords;

        const scored = [...(popular.dishes || [])].sort((a, b) => {
            const aHit = preferredKeywords.some((k) => a.name.toLowerCase().includes(k)) ? 1 : 0;
            const bHit = preferredKeywords.some((k) => b.name.toLowerCase().includes(k)) ? 1 : 0;
            return bHit - aHit || (Number(b.rating) || 0) - (Number(a.rating) || 0);
        });

        const weatherTag = weather
            ? weather.is_rainy
                ? `Rainy & ${weather.temp_c}°C — cozy hot picks!`
                : weather.temp_c >= 30
                  ? `${weather.condition} & ${weather.temp_c}°C — light & refreshing picks!`
                  : weather.temp_c <= 21
                    ? `Cool ${weather.temp_c}°C — warm comfort picks!`
                    : `${weather.condition} & ${weather.temp_c}°C in ${city}`
            : `${timeCtx.period} cravings in ${city}`;

        return NextResponse.json({
            success: true,
            city,
            time_of_day: timeCtx.period,
            headline: timeCtx.headline,
            mood: weatherTag,
            weather,
            dishes: scored.slice(0, 4),
        });
    } catch (error) {
        console.error("Smart suggestions error:", error);
        return NextResponse.json(
            { success: false, message: "Unable to load suggestions." },
            { status: 500 }
        );
    }
}
