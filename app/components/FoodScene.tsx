"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Box, Eye, Play, RotateCw, Sparkles } from "lucide-react";

const FoodStudioCanvas = dynamic(() => import("./FoodStudioCanvas"), {
    ssr: false,
    loading: () => (
        <div className="scene-loading">
            <div className="restaurant-loader" />
            <span>Preparing 3D studio...</span>
        </div>
    ),
});

const THALI_PHOTO_URL =
    "https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=900&q=80";

interface FoodSceneProps {
    theme?: "light" | "dark";
}

export default function FoodScene({ theme = "light" }: FoodSceneProps) {
    // Default to our instant local React Three Fiber 3D Studio (zero external outage/504 risk).
    const [mode, setMode] = useState<"studio" | "sketchfab">("studio");
    const [studioActivated, setStudioActivated] = useState(false);
    const [sketchfabActivated, setSketchfabActivated] = useState(false);
    const [iframeLoaded, setIframeLoaded] = useState(false);
    const [timedOut, setTimedOut] = useState(false);

    const sketchfabSrc = `https://sketchfab.com/models/0b8d45eb3afc4014bcc0eefbbd3a3b19/embed?autostart=1&ui_infos=0&ui_controls=1&ui_hint=0&ui_theme=${theme}&ui_watermark=1&transparent=1`;

    useEffect(() => {
        if (mode !== "sketchfab" || !sketchfabActivated || iframeLoaded) return;
        const timer = window.setTimeout(() => {
            setTimedOut(true);
        }, 8000);
        return () => window.clearTimeout(timer);
    }, [mode, sketchfabActivated, iframeLoaded]);

    function handleSelectMode(nextMode: "studio" | "sketchfab") {
        setMode(nextMode);
        setTimedOut(false);
        if (nextMode === "studio") {
            setStudioActivated(true);
        } else {
            setSketchfabActivated(true);
        }
    }

    return (
        <div className="food-scene-wrapper">
            <div className="food-scene-glow" />

            <div className="food-scene-badge">
                <Sparkles size={13} className="badge-sparkle" />
                <span>
                    {mode === "studio"
                        ? studioActivated
                            ? "Live 3D Studio"
                            : "3D Indian Thali"
                        : iframeLoaded
                          ? "Sketchfab 3D Scan"
                          : "External 3D Scan"}
                </span>
            </div>

            <div className="food-scene-switcher" role="tablist" aria-label="3D view mode">
                <button
                    type="button"
                    role="tab"
                    aria-selected={mode === "studio"}
                    className={mode === "studio" ? "active" : ""}
                    onClick={() => handleSelectMode("studio")}
                >
                    <Eye size={13} /> <span>3D Studio</span>
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={mode === "sketchfab"}
                    className={mode === "sketchfab" ? "active" : ""}
                    onClick={() => handleSelectMode("sketchfab")}
                >
                    <Box size={13} /> <span>Scan</span>
                </button>
            </div>

            <div className="food-scene-stage">
                {mode === "studio" ? (
                    studioActivated ? (
                        <FoodStudioCanvas
                            imageUrl={THALI_PHOTO_URL}
                            plateStyle="brass"
                            accentColor="#ff7043"
                            steam={true}
                        />
                    ) : (
                        <div className="food-scene-poster">
                            <Image
                                src={THALI_PHOTO_URL}
                                alt="Authentic Indian Thali platter"
                                fill
                                sizes="(max-width: 960px) 100vw, 560px"
                                className="object-cover"
                                priority
                            />
                            <button
                                type="button"
                                className="launch-3d-btn"
                                onClick={() => setStudioActivated(true)}
                            >
                                <Play size={15} fill="currentColor" />
                                <span>Explore in 3D</span>
                            </button>
                        </div>
                    )
                ) : (
                    <>
                        {!iframeLoaded && (
                            <div
                                className={`food-scene-poster${sketchfabActivated && !timedOut ? " is-loading" : ""}`}
                            >
                                <Image
                                    src={THALI_PHOTO_URL}
                                    alt="Authentic Indian Thali platter"
                                    fill
                                    sizes="(max-width: 960px) 100vw, 560px"
                                    className="object-cover"
                                    priority
                                />
                                {timedOut ? (
                                    <div className="poster-overlay">
                                        <span>
                                            Sketchfab is currently unavailable (timeout / 504).
                                        </span>
                                        <button
                                            type="button"
                                            className="launch-3d-btn"
                                            onClick={() => handleSelectMode("studio")}
                                        >
                                            <Eye size={15} />
                                            <span>Switch to Instant 3D Studio</span>
                                        </button>
                                    </div>
                                ) : (
                                    <div className="poster-overlay">
                                        <div className="restaurant-loader" />
                                        <span>Loading external Sketchfab scan...</span>
                                    </div>
                                )}
                            </div>
                        )}
                        {sketchfabActivated && (
                            <iframe
                                title="Interactive realistic Indian Thali 3D model"
                                src={sketchfabSrc}
                                allow="autoplay; fullscreen; xr-spatial-tracking"
                                allowFullScreen
                                onLoad={() => {
                                    setIframeLoaded(true);
                                    setTimedOut(false);
                                }}
                                className={iframeLoaded ? "is-loaded" : ""}
                            />
                        )}
                    </>
                )}
            </div>

            <div className="food-scene-instruction">
                <RotateCw size={12} />
                <span>
                    {(mode === "studio" && studioActivated) || iframeLoaded
                        ? "Drag to rotate · Scroll to zoom"
                        : "Tap Explore in 3D for instant WebGL platter"}
                </span>
            </div>
        </div>
    );
}
