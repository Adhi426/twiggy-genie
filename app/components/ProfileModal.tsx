"use client";

import { useEffect, useState } from "react";
import {
    AlertCircle,
    CheckCircle2,
    MapPin,
    Phone,
    Plus,
    Save,
    ShieldAlert,
    User,
    Wallet,
    X,
} from "lucide-react";
import {
    SUPPORTED_CITIES,
    type DietType,
    type SupportedCity,
    type UserProfile,
} from "../lib/types";

interface ProfileModalProps {
    open: boolean;
    accessToken: string;
    currentProfile: UserProfile;
    onClose: () => void;
    onProfileSaved: (profile: UserProfile, newToken: string) => void;
}

const COMMON_ALLERGENS = [
    "peanuts",
    "dairy",
    "gluten",
    "nuts",
    "soy",
    "shellfish",
    "eggs",
    "sesame",
];

const DIET_OPTIONS: { value: DietType; label: string; desc: string }[] = [
    { value: "veg", label: "Vegetarian", desc: "Plant & dairy dishes only" },
    { value: "jain", label: "Jain", desc: "Strict Jain-friendly options" },
    { value: "eggetarian", label: "Eggetarian", desc: "Vegetarian + egg dishes" },
    { value: "nonveg", label: "Non-Veg", desc: "All cuisines & proteins" },
];

export default function ProfileModal({
    open,
    accessToken,
    currentProfile,
    onClose,
    onProfileSaved,
}: ProfileModalProps) {
    const [fullName, setFullName] = useState(currentProfile.full_name);
    const [email, setEmail] = useState(currentProfile.email);
    const [phone, setPhone] = useState(currentProfile.phone);
    const [address, setAddress] = useState(currentProfile.address);
    const [city, setCity] = useState<SupportedCity>(currentProfile.city);
    const [diet, setDiet] = useState<DietType>(currentProfile.diet);
    const [allergens, setAllergens] = useState<string[]>(currentProfile.allergens);
    const [customAllergen, setCustomAllergen] = useState("");
    const [budget, setBudget] = useState(String(currentProfile.budget || 500));

    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    useEffect(() => {
        if (!open || !accessToken) return;
        let cancelled = false;

        async function loadProfile() {
            setLoading(true);
            setError("");
            setSuccess("");

            try {
                const response = await fetch("/api/profile", {
                    headers: { Authorization: `Bearer ${accessToken}` },
                });
                const data = await response.json();
                if (cancelled) return;

                if (response.ok && data.success && data.profile) {
                    const p = data.profile;
                    setFullName(p.full_name || "");
                    setEmail(p.email || "");
                    setPhone(p.phone || "");
                    setAddress(p.address || "");
                    if (SUPPORTED_CITIES.includes(p.city)) {
                        setCity(p.city);
                    }
                    if (["veg", "jain", "eggetarian", "nonveg"].includes(p.diet)) {
                        setDiet(p.diet);
                    }
                    setAllergens(Array.isArray(p.allergens) ? p.allergens : []);
                    setBudget(String(Number(p.budget) || 500));
                }
            } catch {
                // Keep currentProfile values in form.
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        loadProfile();

        return () => {
            cancelled = true;
        };
    }, [open, accessToken]);

    if (!open) return null;

    function toggleAllergen(item: string) {
        const lower = item.toLowerCase();
        setAllergens((prev) =>
            prev.includes(lower)
                ? prev.filter((a) => a !== lower)
                : [...prev, lower]
        );
    }

    function addCustomAllergen() {
        const trimmed = customAllergen.trim().toLowerCase();
        if (!trimmed) return;
        if (!allergens.includes(trimmed)) {
            setAllergens((prev) => [...prev, trimmed]);
        }
        setCustomAllergen("");
    }

    async function handleSave(event: React.FormEvent) {
        event.preventDefault();
        setSaving(true);
        setError("");
        setSuccess("");

        const numericBudget = Number(budget);
        if (!Number.isFinite(numericBudget) || numericBudget <= 0) {
            setError("Please enter a valid positive budget.");
            setSaving(false);
            return;
        }

        try {
            const response = await fetch("/api/profile", {
                method: "PUT",
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    full_name: fullName.trim(),
                    phone: phone.trim(),
                    address: address.trim(),
                    city,
                    diet,
                    allergens,
                    budget: numericBudget,
                }),
            });

            const data = await response.json();

            if (!response.ok || data.success !== true) {
                throw new Error(data.message || "Unable to save profile.");
            }

            setSuccess(
                "Preferences saved! Restaurants, menus and Twiggy Genie now use your updated profile."
            );
            onProfileSaved(data.profile, data.access_token);
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Unable to save profile."
            );
        } finally {
            setSaving(false);
        }
    }

    return (
        <div
            className="tg-modal-overlay"
            onClick={saving ? undefined : onClose}
            role="dialog"
            aria-modal="true"
            aria-label="User profile and preferences"
        >
            <div
                className="tg-modal profile-modal"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="tg-modal-header">
                    <div>
                        <span className="section-kicker">PERSONALIZATION</span>
                        <h2>Profile &amp; Food Preferences</h2>
                    </div>

                    <button
                        type="button"
                        className="icon-circle-btn"
                        disabled={saving}
                        onClick={onClose}
                        aria-label="Close profile"
                    >
                        <X size={20} />
                    </button>
                </div>

                {loading ? (
                    <div className="tg-modal-state">
                        <div className="restaurant-loader" />
                        <p>Loading your preferences...</p>
                    </div>
                ) : (
                    <form className="profile-form" onSubmit={handleSave}>
                        <div className="form-grid-2">
                            <label className="tg-field">
                                <span>
                                    <User size={13} /> Full name
                                </span>
                                <input
                                    type="text"
                                    value={fullName}
                                    onChange={(e) => setFullName(e.target.value)}
                                    placeholder="Your name"
                                />
                            </label>

                            <label className="tg-field">
                                <span>Account email</span>
                                <input
                                    type="email"
                                    value={email}
                                    disabled
                                    placeholder="Managed by Supabase Auth"
                                />
                            </label>
                        </div>

                        <div className="form-grid-2">
                            <label className="tg-field">
                                <span>
                                    <Phone size={13} /> Mobile phone
                                </span>
                                <input
                                    type="tel"
                                    value={phone}
                                    onChange={(e) => setPhone(e.target.value)}
                                    placeholder="+919876543210"
                                />
                            </label>

                            <label className="tg-field">
                                <span>
                                    <MapPin size={13} /> City
                                </span>
                                <select
                                    value={city}
                                    onChange={(e) =>
                                        setCity(e.target.value as SupportedCity)
                                    }
                                >
                                    {SUPPORTED_CITIES.map((c) => (
                                        <option key={c} value={c}>
                                            {c}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        </div>

                        <label className="tg-field">
                            <span>
                                <Wallet size={13} /> Target meal budget (₹)
                            </span>
                            <input
                                type="number"
                                min={50}
                                max={50000}
                                step={50}
                                value={budget}
                                onChange={(e) => setBudget(e.target.value)}
                            />
                        </label>

                        <label className="tg-field">
                            <span>Delivery address</span>
                            <input
                                type="text"
                                value={address}
                                onChange={(e) => setAddress(e.target.value)}
                                placeholder="Flat, street, landmark (used in checkout preview)"
                            />
                        </label>

                        <div className="tg-field">
                            <span>Dietary preference</span>
                            <div className="diet-selector-grid">
                                {DIET_OPTIONS.map((option) => (
                                    <button
                                        key={option.value}
                                        type="button"
                                        className={`diet-option-card ${
                                            diet === option.value ? "active" : ""
                                        }`}
                                        onClick={() => setDiet(option.value)}
                                    >
                                        <strong>{option.label}</strong>
                                        <small>{option.desc}</small>
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="tg-field">
                            <span>
                                <ShieldAlert size={13} /> Allergens to exclude
                            </span>
                            <div className="allergen-chip-grid">
                                {Array.from(
                                    new Set([...COMMON_ALLERGENS, ...allergens])
                                ).map((item) => {
                                    const active = allergens.includes(item);
                                    return (
                                        <button
                                            key={item}
                                            type="button"
                                            className={`allergen-chip ${
                                                active ? "active" : ""
                                            }`}
                                            onClick={() => toggleAllergen(item)}
                                        >
                                            {active ? "✕ " : ""}
                                            {item}
                                        </button>
                                    );
                                })}
                            </div>
                            <div className="custom-allergen-row">
                                <input
                                    type="text"
                                    value={customAllergen}
                                    onChange={(e) =>
                                        setCustomAllergen(e.target.value)
                                    }
                                    placeholder="Add custom allergen (e.g. mustard)"
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                            e.preventDefault();
                                            addCustomAllergen();
                                        }
                                    }}
                                />
                                <button
                                    type="button"
                                    className="outline-button"
                                    onClick={addCustomAllergen}
                                >
                                    <Plus size={14} /> Add
                                </button>
                            </div>
                        </div>

                        {error && (
                            <div className="tg-inline-alert error">
                                <AlertCircle size={16} />
                                <span>{error}</span>
                            </div>
                        )}

                        {success && (
                            <div className="tg-inline-alert success">
                                <CheckCircle2 size={16} />
                                <span>{success}</span>
                            </div>
                        )}

                        <div className="checkout-actions">
                            <button
                                type="button"
                                className="outline-button"
                                disabled={saving}
                                onClick={onClose}
                            >
                                Close
                            </button>
                            <button
                                type="submit"
                                className="primary-button"
                                disabled={saving}
                            >
                                <Save size={16} />
                                {saving ? "Saving..." : "Save preferences"}
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
}
