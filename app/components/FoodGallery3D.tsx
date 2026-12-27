"use client";

import Image from "next/image";
import { useState } from "react";
import dynamic from "next/dynamic";
import {
    ArrowRight,
    Box,
    Clock,
    Flame,
    Image as ImageIcon,
    Play,
    RotateCw,
    Sparkles,
} from "lucide-react";
import type { PlateStyle } from "./FoodStudioCanvas";

const FoodStudioCanvas = dynamic(() => import("./FoodStudioCanvas"), {
    ssr: false,
    loading: () => (
        <div className="gallery3d-loading">
            <div className="restaurant-loader" />
            <span>Rendering interactive 3D platter...</span>
        </div>
    ),
});

interface FoodShowcaseItem {
    id: string;
    title: string;
    cuisine: string;
    subtitle: string;
    searchQuery: string;
    imageUrl: string;
    plateStyle: PlateStyle;
    accentColor: string;
    prepTime: string;
    spice: string;
    steam: boolean;
    sketchfabUrl?: string;
}

const SHOWCASE_ITEMS: FoodShowcaseItem[] = [
    {
        id: "thali",
        title: "South Indian Meals",
        cuisine: "South Indian",
        subtitle: "Traditional brass thali with sambar, rasam, poriyal, rice & papad.",
        searchQuery: "South Indian",
        imageUrl: "https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=800&q=80",
        plateStyle: "brass",
        accentColor: "#ff7043",
        prepTime: "20 min",
        spice: "Medium",
        steam: true,
        sketchfabUrl:
            "https://sketchfab.com/models/0b8d45eb3afc4014bcc0eefbbd3a3b19/embed?autostart=1&ui_infos=0&ui_controls=1&ui_hint=0&ui_theme=light&ui_watermark=1&transparent=1",
    },
    {
        id: "dosa",
        title: "Masala Dosa",
        cuisine: "South Indian",
        subtitle: "Crisp golden crepe filled with spiced potato masala & coconut chutney.",
        searchQuery: "Dosa",
        imageUrl: "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=800&q=80",
        plateStyle: "leaf",
        accentColor: "#65a765",
        prepTime: "15 min",
        spice: "Medium",
        steam: true,
    },
    {
        id: "idli",
        title: "Idli & Sambar",
        cuisine: "South Indian",
        subtitle: "Pillowy steamed rice cakes paired with aromatic lentil sambar.",
        searchQuery: "Idli",
        imageUrl: "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=800&q=80",
        plateStyle: "ceramic",
        accentColor: "#65a765",
        prepTime: "12 min",
        spice: "Mild",
        steam: true,
    },
    {
        id: "biryani",
        title: "Royal Biryani",
        cuisine: "Biryani",
        subtitle: "Slow-cooked saffron basmati layered with caramelized onions & whole spices.",
        searchQuery: "Biryani",
        imageUrl: "https://images.unsplash.com/photo-1631515243349-e0cb75fb8d3a?auto=format&fit=crop&w=800&q=80",
        plateStyle: "brass",
        accentColor: "#e6a23c",
        prepTime: "28 min",
        spice: "Spicy",
        steam: true,
    },
    {
        id: "pizza",
        title: "Artisan Pizza",
        cuisine: "Italian",
        subtitle: "Stone-baked sourdough crust topped with blistered mozzarella & fresh basil.",
        searchQuery: "Pizza",
        imageUrl: "https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=800&q=80",
        plateStyle: "wood",
        accentColor: "#ff7043",
        prepTime: "22 min",
        spice: "Mild",
        steam: false,
    },
    {
        id: "burger",
        title: "Gourmet Burger",
        cuisine: "Fast Food",
        subtitle: "Toasted brioche bun stacked with melted cheese, crisp greens & house sauce.",
        searchQuery: "Pav",
        imageUrl: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=80",
        plateStyle: "slate",
        accentColor: "#ff7043",
        prepTime: "16 min",
        spice: "Medium",
        steam: false,
    },
    {
        id: "chinese",
        title: "Wok Noodles & Chinese",
        cuisine: "Chinese",
        subtitle: "Smoky wok-tossed noodles with crisp seasonal vegetables & umami glaze.",
        searchQuery: "Chinese",
        imageUrl: "https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=800&q=80",
        plateStyle: "slate",
        accentColor: "#d9534f",
        prepTime: "18 min",
        spice: "Medium",
        steam: true,
    },
    {
        id: "desserts",
        title: "Signature Desserts",
        cuisine: "Desserts",
        subtitle: "Velvety chocolate brownies, warm gulab jamun & chilled rasmalai.",
        searchQuery: "Desserts",
        imageUrl: "https://images.unsplash.com/photo-1606313564200-e75d5e30476c?auto=format&fit=crop&w=800&q=80",
        plateStyle: "ceramic",
        accentColor: "#b46d3d",
        prepTime: "10 min",
        spice: "Sweet",
        steam: false,
    },
];

interface FoodGallery3DProps {
    onExploreDish: (query: string) => void;
    onAskGenie: (prompt: string) => void;
}

export default function FoodGallery3D({
    onExploreDish,
    onAskGenie,
}: FoodGallery3DProps) {
    const [activeId, setActiveId] = useState(SHOWCASE_ITEMS[0].id);
    const [viewMode, setViewMode] = useState<"3d" | "photo">("photo");

    const active =
        SHOWCASE_ITEMS.find((item) => item.id === activeId) ?? SHOWCASE_ITEMS[0];

    function handleSwitchTo3D() {
        setViewMode("3d");
    }

    return (
        <section className="gallery3d-section" id="showcase-3d">
            <div className="gallery3d-header">
                <div>
                    <span className="section-kicker">
                        <Sparkles size={14} /> INTERACTIVE 3D MENU
                    </span>
                    <h2>
                        Feast your eyes in <span>3D.</span>
                    </h2>
                    <p>
                        Spin, inspect and explore 8 signature dishes in our interactive
                        studio before ordering with Twiggy Genie.
                    </p>
                </div>

                <div className="gallery3d-mode-toggle">
                    <button
                        type="button"
                        className={viewMode === "photo" ? "active" : ""}
                        onClick={() => setViewMode("photo")}
                    >
                        <ImageIcon size={15} /> HD Photo
                    </button>
                    <button
                        type="button"
                        className={viewMode === "3d" ? "active" : ""}
                        onClick={handleSwitchTo3D}
                    >
                        <Box size={15} /> 3D View
                    </button>
                </div>
            </div>

            <div className="gallery3d-layout">
                <div className="gallery3d-tabs" role="tablist" aria-label="3D food dishes">
                    {SHOWCASE_ITEMS.map((item) => (
                        <button
                            key={item.id}
                            type="button"
                            role="tab"
                            aria-selected={item.id === active.id}
                            className={`gallery3d-tab ${item.id === active.id ? "active" : ""}`}
                            onClick={() => setActiveId(item.id)}
                        >
                            <Image
                                src={item.imageUrl}
                                alt={item.title}
                                width={48}
                                height={48}
                                className="gallery3d-tab-img"
                            />
                            <div className="gallery3d-tab-info">
                                <strong>{item.title}</strong>
                                <span>
                                    {item.sketchfabUrl ? "Live 3D Model" : item.cuisine}
                                </span>
                            </div>
                        </button>
                    ))}
                </div>

                <div className="gallery3d-stage-card">
                    <div className="gallery3d-stage-visual">
                        {viewMode === "photo" ? (
                            <div className="gallery3d-photo-view">
                                <Image
                                    src={active.imageUrl}
                                    alt={active.title}
                                    fill
                                    sizes="(max-width: 960px) 100vw, 800px"
                                    className="object-cover"
                                />
                                <button
                                    type="button"
                                    className="launch-3d-btn"
                                    onClick={handleSwitchTo3D}
                                >
                                    <Play size={15} fill="currentColor" />
                                    <span>Launch 3D View</span>
                                </button>
                            </div>
                        ) : (
                            <FoodStudioCanvas
                                key={active.id}
                                imageUrl={active.imageUrl}
                                plateStyle={active.plateStyle}
                                accentColor={active.accentColor}
                                steam={active.steam}
                                compact={true}
                            />
                        )}

                        <span className="gallery3d-stage-pill">
                            {viewMode === "photo" ? (
                                <>
                                    <ImageIcon size={12} /> High-Res Food Photo
                                </>
                            ) : (
                                <>
                                    <RotateCw size={12} /> 3D Studio · Drag to spin
                                </>
                            )}
                        </span>
                    </div>

                    <div className="gallery3d-stage-meta">
                        <div>
                            <span className="gallery3d-cuisine-tag">{active.cuisine}</span>
                            <h3>{active.title}</h3>
                            <p>{active.subtitle}</p>
                            <div className="gallery3d-chips">
                                <span>
                                    <Clock size={13} /> ~{active.prepTime}
                                </span>
                                <span>
                                    <Flame size={13} /> {active.spice}
                                </span>
                            </div>
                        </div>

                        <div className="gallery3d-cta-group">
                            <button
                                type="button"
                                className="primary-button"
                                onClick={() => onExploreDish(active.searchQuery)}
                            >
                                Find restaurants <ArrowRight size={16} />
                            </button>
                            <button
                                type="button"
                                className="outline-button"
                                onClick={() =>
                                    onAskGenie(`Recommend the best ${active.title} near me.`)
                                }
                            >
                                <Sparkles size={15} /> Ask Genie
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <p className="gallery3d-footnote">
                Tap Launch 3D View anytime — 3D scenes load on demand so the page
                stays fast on mobile and desktop.
            </p>
        </section>
    );
}
