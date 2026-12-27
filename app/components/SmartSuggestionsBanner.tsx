"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import {
    Cloud,
    CloudRain,
    Clock,
    Plus,
    Sparkles,
    Sun,
    Store,
} from "lucide-react";
import type { Dish } from "../lib/types";
import { getDishImage } from "../lib/foodImages";

interface SuggestionsPayload {
    city: string;
    time_of_day: string;
    headline: string;
    mood: string;
    weather: {
        temp_c: number;
        condition: string;
        icon: string;
        is_rainy: boolean;
    } | null;
    dishes: Dish[];
}

interface SmartSuggestionsBannerProps {
    accessToken: string;
    onQuickAdd: (dish: Dish) => Promise<void>;
}

export default function SmartSuggestionsBanner({
    accessToken,
    onQuickAdd,
}: SmartSuggestionsBannerProps) {
    const [data, setData] = useState<SuggestionsPayload | null>(null);
    const [addingId, setAddingId] = useState<string | null>(null);

    useEffect(() => {
        if (!accessToken) return;
        let cancelled = false;

        async function load() {
            try {
                const res = await fetch("/api/suggestions", {
                    headers: { Authorization: `Bearer ${accessToken}` },
                });
                const json = await res.json();
                if (!cancelled && res.ok && json.success) {
                    setData(json);
                }
            } catch {
                // silently skip if unavailable
            }
        }

        void load();
        return () => {
            cancelled = true;
        };
    }, [accessToken]);

    if (!data || !data.dishes || data.dishes.length === 0) return null;

    const WeatherIcon =
        data.weather?.icon === "rain"
            ? CloudRain
            : data.weather?.icon === "cloud"
              ? Cloud
              : Sun;

    async function handleAdd(dish: Dish) {
        if (addingId) return;
        setAddingId(dish.id);
        try {
            await onQuickAdd(dish);
        } finally {
            setAddingId(null);
        }
    }

    return (
        <section className="smart-suggestions-section" aria-label="Time and weather recommendations">
            <div className="smart-suggestions-card">
                <div className="smart-suggestions-head">
                    <div>
                        <span className="section-kicker">
                            <Sparkles size={13} /> SMART PICKS FOR RIGHT NOW
                        </span>
                        <h3>{data.headline}</h3>
                    </div>

                    <div className="weather-mood-pills">
                        <span className="mood-pill">
                            <Clock size={13} /> {data.time_of_day}
                        </span>
                        <span className="mood-pill weather">
                            <WeatherIcon size={13} /> {data.mood}
                        </span>
                    </div>
                </div>

                <div className="smart-suggestions-grid">
                    {data.dishes.map((dish) => (
                        <article className="smart-pick-item" key={dish.id}>
                            <div className="smart-pick-img">
                                <Image
                                    src={getDishImage(dish.name)}
                                    alt={dish.name}
                                    fill
                                    sizes="84px"
                                    className="object-cover"
                                />
                            </div>
                            <div className="smart-pick-info">
                                <strong>{dish.name}</strong>
                                {dish.restaurant && (
                                    <small>
                                        <Store size={11} /> {dish.restaurant.name}
                                    </small>
                                )}
                                <div className="smart-pick-bottom">
                                    <span>₹{Number(dish.price).toFixed(0)}</span>
                                    <button
                                        type="button"
                                        className="quick-add-btn"
                                        disabled={addingId === dish.id}
                                        onClick={() => void handleAdd(dish)}
                                    >
                                        <Plus size={12} />{" "}
                                        {addingId === dish.id ? "..." : "Add"}
                                    </button>
                                </div>
                            </div>
                        </article>
                    ))}
                </div>
            </div>
        </section>
    );
}
