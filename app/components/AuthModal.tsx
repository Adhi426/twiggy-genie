"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, Lock, Mail, User, X } from "lucide-react";
import {
    SUPPORTED_CITIES,
    type DietType,
    type SupportedCity,
    type UserProfile,
} from "../lib/types";

interface AuthModalProps {
    open: boolean;
    defaultCity: SupportedCity;
    onClose: () => void;
    onAuthenticated: (token: string, profile: UserProfile) => void;
}

export default function AuthModal({
    open,
    defaultCity,
    onClose,
    onAuthenticated,
}: AuthModalProps) {
    const [mode, setMode] = useState<"signin" | "signup">("signin");
    const [fullName, setFullName] = useState("");
    const [city, setCity] = useState<SupportedCity>(defaultCity);
    const [diet, setDiet] = useState<DietType>("veg");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    if (!open) return null;

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (submitting) return;
        setSubmitting(true);
        setError("");
        setSuccess("");

        try {
            const response = await fetch("/api/auth/session", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    mode,
                    email: email.trim(),
                    password,
                    full_name: mode === "signup" ? fullName.trim() : undefined,
                    city: mode === "signup" ? city : undefined,
                    diet: mode === "signup" ? diet : undefined,
                }),
            });

            const data = await response.json();

            if (!response.ok || data.success !== true || !data.access_token) {
                throw new Error(data.message || "Authentication failed.");
            }

            setSuccess(data.message || "Success!");
            onAuthenticated(data.access_token, data.profile);
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Authentication failed."
            );
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <div
            className="tg-modal-overlay"
            onClick={submitting ? undefined : onClose}
            role="dialog"
            aria-modal="true"
            aria-label="Sign in or create account"
        >
            <div
                className="tg-modal auth-modal"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="tg-modal-header">
                    <div>
                        <span className="section-kicker">TWIGGY GENIE ACCOUNT</span>
                        <h2>{mode === "signin" ? "Welcome back" : "Create account"}</h2>
                    </div>

                    <button
                        type="button"
                        className="icon-circle-btn"
                        disabled={submitting}
                        onClick={onClose}
                        aria-label="Close sign in dialog"
                    >
                        <X size={20} />
                    </button>
                </div>

                <div className="auth-tabs" role="tablist" aria-label="Account mode">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={mode === "signin"}
                        className={mode === "signin" ? "active" : ""}
                        onClick={() => {
                            setMode("signin");
                            setError("");
                            setSuccess("");
                        }}
                    >
                        Sign In
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={mode === "signup"}
                        className={mode === "signup" ? "active" : ""}
                        onClick={() => {
                            setMode("signup");
                            setError("");
                            setSuccess("");
                        }}
                    >
                        Sign Up
                    </button>
                </div>

                <form className="profile-form" onSubmit={handleSubmit}>
                    {mode === "signup" && (
                        <>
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
                                        required
                                    />
                                </label>

                                <label className="tg-field">
                                    <span>City</span>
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
                                <span>Dietary preference</span>
                                <select
                                    value={diet}
                                    onChange={(e) =>
                                        setDiet(e.target.value as DietType)
                                    }
                                >
                                    <option value="veg">Vegetarian</option>
                                    <option value="jain">Jain</option>
                                    <option value="eggetarian">Eggetarian</option>
                                    <option value="nonveg">Non-Veg</option>
                                </select>
                            </label>
                        </>
                    )}

                    <label className="tg-field">
                        <span>
                            <Mail size={13} /> Email address
                        </span>
                        <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@example.com"
                            autoComplete="email"
                            required
                        />
                    </label>

                    <label className="tg-field">
                        <span>
                            <Lock size={13} /> Password
                        </span>
                        <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Minimum 6 characters"
                            autoComplete={
                                mode === "signin"
                                    ? "current-password"
                                    : "new-password"
                            }
                            minLength={6}
                            required
                        />
                    </label>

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

                    <button
                        type="submit"
                        className="primary-button full-width-btn"
                        disabled={submitting}
                    >
                        {submitting
                            ? "Please wait..."
                            : mode === "signin"
                              ? "Sign In"
                              : "Create Account"}
                    </button>

                    <p className="auth-footnote">
                        Powered by Supabase Auth. Guest exploration continues to work
                        seamlessly without signing in.
                    </p>
                </form>
            </div>
        </div>
    );
}
