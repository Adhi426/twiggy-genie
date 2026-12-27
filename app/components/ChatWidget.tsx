"use client";

import { useEffect, useRef, useState } from "react";
import {
    Bot,
    Clock3,
    Flame,
    Leaf,
    MessageCircle,
    Mic,
    MicOff,
    Plus,
    RotateCcw,
    Send,
    ShieldCheck,
    ShoppingBag,
    Sparkles,
    Star,
    Store,
    User,
    Utensils,
    Volume2,
    VolumeX,
    Wallet,
    Wrench,
    X,
} from "lucide-react";
import type { ChatMessage, ChatUiCard, ToolTraceItem } from "../lib/types";

interface ChatWidgetProps {
    open: boolean;
    token: string;
    tokenLoading: boolean;
    city: string;
    diet: string;
    cartCount: number;
    input: string;
    onInputChange: (value: string) => void;
    onOpen: () => void;
    onClose: () => void;
    onOpenCart: () => void;
    onOpenRestaurant: (externalId: string) => void;
    onQuickAddDish: (dishId: string, dishName: string) => Promise<void>;
    onOpenCheckout: () => void;
    onAssistantActionCompleted: () => void;
    onToast: (type: "success" | "error" | "info", text: string) => void;
}

const CHAT_STORAGE_KEY = "twiggy_genie_chat_history_v1";

const WELCOME_MESSAGE: ChatMessage = {
    role: "assistant",
    content:
        "Hey! I'm **Twiggy Genie**, your AI food companion. Tell me what you're craving, tap the mic to speak, or ask me to build your cart & track orders!",
};

const SUGGESTIONS = [
    { label: "Best dosa spots", prompt: "Find the best dosa restaurants near me.", icon: Utensils },
    { label: "Bhai spicy veg ₹300", prompt: "Bhai kuch spicy veg under ₹300 dikhao.", icon: Flame },
    { label: "Veg restaurants", prompt: "Show vegetarian restaurants.", icon: Leaf },
    { label: "Under ₹300", prompt: "Recommend food under ₹300.", icon: Wallet },
    { label: "Jain-friendly", prompt: "Find Jain-friendly food.", icon: Leaf },
    { label: "Add 2 masala dosas", prompt: "Add two masala dosas to my cart.", icon: ShoppingBag },
    { label: "Show my cart", prompt: "Show my cart.", icon: ShoppingBag },
    { label: "Track latest order", prompt: "Track my latest order.", icon: Clock3 },
];

function stripMarkdownForSpeech(text: string): string {
    return text
        .replace(/#{1,6}\s*/g, "")
        .replace(/\*\*([^*]+)\*\*/g, "$1")
        .replace(/[`_*]/g, "")
        .replace(/₹/g, "rupees ")
        .replace(/\s+/g, " ")
        .trim();
}

function loadInitialMessages(): ChatMessage[] {
    if (typeof window === "undefined") return [WELCOME_MESSAGE];
    try {
        const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
        if (!raw) return [WELCOME_MESSAGE];
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed.slice(-20);
        }
    } catch {
        // ignore invalid saved chat
    }
    return [WELCOME_MESSAGE];
}

function renderInlineBold(text: string) {
    const parts = text.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, idx) =>
        part.startsWith("**") && part.endsWith("**") ? (
            <strong key={idx}>{part.slice(2, -2)}</strong>
        ) : (
            <span key={idx}>{part}</span>
        )
    );
}

function renderMessageText(content: string) {
    const lines = content.split("\n");
    return lines.map((rawLine, i) => {
        const line = rawLine.trim();
        if (!line) {
            return <div key={i} className="chat-md-spacer" />;
        }

        const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
        if (headingMatch) {
            return (
                <div key={i} className="chat-md-heading">
                    {renderInlineBold(headingMatch[1])}
                </div>
            );
        }

        const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
        if (bulletMatch) {
            return (
                <div key={i} className="chat-md-bullet">
                    <span className="chat-md-dot">•</span>
                    <span>{renderInlineBold(bulletMatch[1])}</span>
                </div>
            );
        }

        return (
            <div key={i} className="chat-md-para">
                {renderInlineBold(rawLine)}
            </div>
        );
    });
}

type SpeechRecognitionLike = {
    lang: string;
    interimResults: boolean;
    maxAlternatives: number;
    start: () => void;
    stop: () => void;
    onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
    onerror: (() => void) | null;
    onend: (() => void) | null;
};

export default function ChatWidget({
    open,
    token,
    tokenLoading,
    city,
    diet,
    cartCount,
    input,
    onInputChange,
    onOpen,
    onClose,
    onOpenCart,
    onOpenRestaurant,
    onQuickAddDish,
    onOpenCheckout,
    onAssistantActionCompleted,
    onToast,
}: ChatWidgetProps) {
    const [messages, setMessages] = useState<ChatMessage[]>(() => loadInitialMessages());
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [addingDishId, setAddingDishId] = useState<string | null>(null);
    const [listening, setListening] = useState(false);
    const [voiceOutputEnabled, setVoiceOutputEnabled] = useState(false);
    const [speakingIdx, setSpeakingIdx] = useState<number | null>(null);
    const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
    const chatEndRef = useRef<HTMLDivElement>(null);

    function stopSpeaking() {
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
            window.speechSynthesis.cancel();
        }
        setSpeakingIdx(null);
    }

    function speakText(text: string, idx: number) {
        if (typeof window === "undefined" || !("speechSynthesis" in window)) {
            onToast("error", "Speech output is not supported in this browser.");
            return;
        }
        if (speakingIdx === idx) {
            stopSpeaking();
            return;
        }
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(stripMarkdownForSpeech(text));
        utterance.lang = "en-IN";
        utterance.rate = 1.03;
        const voices = window.speechSynthesis.getVoices();
        const indianVoice = voices.find((v) =>
            v.lang.toLowerCase().includes("en-in")
        );
        if (indianVoice) utterance.voice = indianVoice;
        utterance.onend = () => setSpeakingIdx(null);
        utterance.onerror = () => setSpeakingIdx(null);
        setSpeakingIdx(idx);
        window.speechSynthesis.speak(utterance);
    }

    useEffect(() => {
        try {
            window.localStorage.setItem(
                CHAT_STORAGE_KEY,
                JSON.stringify(messages.slice(-20))
            );
        } catch {
            // ignore quota errors
        }
    }, [messages]);

    useEffect(() => {
        if (open) {
            chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
        }
    }, [messages, loading, open]);

    function handleNewChat() {
        setMessages([WELCOME_MESSAGE]);
        setError("");
        try {
            window.localStorage.removeItem(CHAT_STORAGE_KEY);
        } catch {
            // ignore
        }
        onToast("info", "Started a fresh Genie conversation");
    }

    function toggleVoiceInput() {
        if (typeof window === "undefined") return;

        if (listening && recognitionRef.current) {
            recognitionRef.current.stop();
            setListening(false);
            return;
        }

        const win = window as unknown as {
            SpeechRecognition?: new () => SpeechRecognitionLike;
            webkitSpeechRecognition?: new () => SpeechRecognitionLike;
        };
        const SpeechRecognitionCtor =
            win.SpeechRecognition || win.webkitSpeechRecognition;

        if (!SpeechRecognitionCtor) {
            onToast("error", "Voice input is not supported in this browser.");
            return;
        }

        const rec = new SpeechRecognitionCtor();
        rec.lang = "en-IN";
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        rec.onresult = (event) => {
            const transcript = event.results?.[0]?.[0]?.transcript || "";
            if (transcript) {
                onInputChange(transcript);
                onToast("info", `Heard: "${transcript}"`);
            }
        };
        rec.onerror = () => {
            setListening(false);
            onToast("error", "Could not capture voice input.");
        };
        rec.onend = () => {
            setListening(false);
        };

        recognitionRef.current = rec;
        setListening(true);
        try {
            rec.start();
        } catch {
            setListening(false);
        }
    }

    async function handleDishAdd(dishId: string, dishName: string) {
        if (addingDishId) return;
        setAddingDishId(dishId);
        try {
            await onQuickAddDish(dishId, dishName);
        } finally {
            setAddingDishId(null);
        }
    }

    async function sendMessage(overrideText?: string) {
        const content = (overrideText ?? input).trim();
        if (!content || loading || !token) return;

        const updatedMessages: ChatMessage[] = [
            ...messages,
            { role: "user", content },
        ];

        setMessages(updatedMessages);
        onInputChange("");
        setLoading(true);
        setError("");

        try {
            const apiMessages = updatedMessages
                .slice(-20)
                .map(({ role, content: msgContent }) => ({
                    role,
                    content: msgContent,
                }));

            const response = await fetch("/api/chat", {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ messages: apiMessages }),
            });

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(data.message || "Genie could not respond.");
            }

            const reply =
                typeof data.reply === "string"
                    ? data.reply
                    : data.reply?.message || "How else can I help you?";

            const uiCards: ChatUiCard[] = Array.isArray(data.ui_cards)
                ? data.ui_cards
                : [];
            const toolTrace: ToolTraceItem[] = Array.isArray(data.tool_trace)
                ? data.tool_trace
                : [];

            setMessages((prev) => {
                const next = [
                    ...prev,
                    {
                        role: "assistant" as const,
                        content: reply,
                        ui_cards: uiCards,
                        tool_trace: toolTrace,
                    },
                ];
                if (voiceOutputEnabled) {
                    speakText(reply, next.length - 1);
                }
                return next;
            });
            onAssistantActionCompleted();
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Something went wrong."
            );
        } finally {
            setLoading(false);
        }
    }

    function renderUiCard(card: ChatUiCard, idx: number) {
        if (card.type === "restaurants") {
            return (
                <div className="chat-ui-card-group" key={idx}>
                    {card.items.map((rest) => (
                        <button
                            key={rest.external_id}
                            type="button"
                            className="chat-mini-rest-card"
                            onClick={() => {
                                onClose();
                                onOpenRestaurant(rest.external_id);
                            }}
                        >
                            <div>
                                <strong>
                                    <Store size={12} /> {rest.name}
                                </strong>
                                <small>
                                    {(rest.cuisine || []).join(", ") || rest.city}
                                </small>
                            </div>
                            <span className="chat-mini-rating">
                                {rest.rating != null && (
                                    <>
                                        <Star size={10} fill="currentColor" />{" "}
                                        {Number(rest.rating).toFixed(1)}
                                    </>
                                )}
                                <span className="chat-mini-cta">Menu →</span>
                            </span>
                        </button>
                    ))}
                </div>
            );
        }

        if (card.type === "dishes") {
            return (
                <div className="chat-ui-card-group" key={idx}>
                    {card.restaurant_name && (
                        <small className="chat-card-group-title">
                            From {card.restaurant_name}
                        </small>
                    )}
                    {card.items.map((dish) => (
                        <div className="chat-mini-dish-card" key={dish.external_id}>
                            <div>
                                <strong>{dish.name}</strong>
                                <small>
                                    ₹{Number(dish.price).toFixed(0)}
                                    {dish.jain_friendly ? " · Jain" : ""}
                                    {dish.rating != null
                                        ? ` · ⭐ ${Number(dish.rating).toFixed(1)}`
                                        : ""}
                                </small>
                            </div>
                            <button
                                type="button"
                                className="chat-mini-add-btn"
                                disabled={addingDishId === dish.external_id}
                                onClick={() =>
                                    handleDishAdd(dish.external_id, dish.name)
                                }
                            >
                                <Plus size={12} />
                                {addingDishId === dish.external_id ? "..." : "Add"}
                            </button>
                        </div>
                    ))}
                </div>
            );
        }

        if (card.type === "order_preview") {
            const p = card.preview;
            return (
                <div className="chat-order-preview-card" key={idx}>
                    <div className="chat-preview-head">
                        <ShieldCheck size={14} />
                        <strong>Order Preview · {p.restaurant}</strong>
                    </div>
                    <div className="chat-preview-lines">
                        {p.items.map((it) => (
                            <div key={it.dish_id}>
                                <span>
                                    {it.quantity}× {it.name}
                                </span>
                                <strong>₹{Number(it.subtotal).toFixed(0)}</strong>
                            </div>
                        ))}
                    </div>
                    <div className="chat-preview-total">
                        <span>Total (incl. ₹{p.delivery_fee} delivery)</span>
                        <strong>₹{p.total.toFixed(2)}</strong>
                    </div>
                    <button
                        type="button"
                        className="primary-button full-width-btn chat-preview-cta"
                        onClick={() => {
                            onClose();
                            onOpenCheckout();
                        }}
                    >
                        Review &amp; Confirm in Checkout
                    </button>
                </div>
            );
        }

        return null;
    }

    if (!open) {
        return (
            <button
                type="button"
                className="floating-chat"
                onClick={onOpen}
                aria-label="Open Twiggy Genie chat"
            >
                <span className="floating-chat-icon">
                    <MessageCircle size={22} />
                </span>
                <span>Ask Twiggy Genie</span>
                <span className="chat-pulse" />
            </button>
        );
    }

    return (
        <div className="chat-overlay" role="dialog" aria-label="Twiggy Genie AI Assistant">
            <div className="chat-window">
                <div className="chat-header">
                    <div className="chat-brand">
                        <div className="chat-avatar">
                            <Bot size={22} />
                        </div>
                        <div>
                            <strong>Twiggy Genie</strong>
                            <small>
                                <span className="online-dot" />
                                {city} · {diet.toUpperCase()} · Gemini + MCP
                            </small>
                        </div>
                    </div>

                    <div className="chat-header-actions">
                        <button
                            type="button"
                            className="chat-cart-pill"
                            onClick={onOpenCart}
                            aria-label={`Open cart (${cartCount} items)`}
                            title="Live Cart"
                        >
                            <ShoppingBag size={13} />
                            <span>{cartCount}</span>
                        </button>
                        <button
                            type="button"
                            className={`chat-close ${voiceOutputEnabled ? "voice-on" : ""}`}
                            onClick={() => {
                                if (voiceOutputEnabled) stopSpeaking();
                                setVoiceOutputEnabled((v) => !v);
                                onToast(
                                    "info",
                                    voiceOutputEnabled
                                        ? "Voice replies muted"
                                        : "Voice replies enabled (en-IN)"
                                );
                            }}
                            aria-label={
                                voiceOutputEnabled
                                    ? "Mute voice replies"
                                    : "Enable voice replies"
                            }
                            title={
                                voiceOutputEnabled
                                    ? "Voice replies ON"
                                    : "Enable voice replies"
                            }
                        >
                            {voiceOutputEnabled ? (
                                <Volume2 size={16} />
                            ) : (
                                <VolumeX size={16} />
                            )}
                        </button>
                        <button
                            type="button"
                            className="chat-close"
                            onClick={handleNewChat}
                            aria-label="New chat"
                            title="New chat"
                        >
                            <RotateCcw size={16} />
                        </button>
                        <button
                            type="button"
                            className="chat-close"
                            onClick={onClose}
                            aria-label="Close chat"
                        >
                            <X size={20} />
                        </button>
                    </div>
                </div>

                <div className="chat-welcome">
                    <Sparkles size={15} />
                    <span>Interactive restaurant, dish &amp; checkout cards enabled</span>
                </div>

                <div className="chat-messages">
                    {messages.map((message, index) => (
                        <div key={`${message.role}-${index}`} className="chat-turn-block">
                            <div
                                className={`message-row ${
                                    message.role === "user"
                                        ? "user-row"
                                        : "assistant-row"
                                }`}
                            >
                                {message.role === "assistant" && (
                                    <div className="message-avatar assistant">
                                        <Bot size={15} />
                                    </div>
                                )}

                                <div className="message-bubble">
                                    {renderMessageText(message.content)}
                                    {message.role === "assistant" && (
                                        <button
                                            type="button"
                                            className={`msg-speak-btn ${
                                                speakingIdx === index ? "active" : ""
                                            }`}
                                            onClick={() =>
                                                speakText(message.content, index)
                                            }
                                            aria-label={
                                                speakingIdx === index
                                                    ? "Stop speaking"
                                                    : "Read message aloud"
                                            }
                                            title={
                                                speakingIdx === index
                                                    ? "Stop"
                                                    : "Listen"
                                            }
                                        >
                                            {speakingIdx === index ? (
                                                <>
                                                    <VolumeX size={11} /> Stop
                                                </>
                                            ) : (
                                                <>
                                                    <Volume2 size={11} /> Listen
                                                </>
                                            )}
                                        </button>
                                    )}
                                </div>

                                {message.role === "user" && (
                                    <div className="message-avatar user">
                                        <User size={15} />
                                    </div>
                                )}
                            </div>

                            {message.tool_trace && message.tool_trace.length > 0 && (
                                <details className="tool-trace-box">
                                    <summary>
                                        <Wrench size={11} />
                                        <span>
                                            {message.tool_trace.length} MCP tool{" "}
                                            {message.tool_trace.length === 1
                                                ? "call"
                                                : "calls"}
                                        </span>
                                    </summary>
                                    <div className="tool-trace-list">
                                        {message.tool_trace.map((t, tIdx) => (
                                            <div
                                                key={`${t.name}-${tIdx}`}
                                                className={`tool-trace-item ${
                                                    t.ok ? "ok" : "err"
                                                }`}
                                            >
                                                <span className="trace-dot" />
                                                <code>{t.name}</code>
                                                <small>{t.duration_ms}ms</small>
                                            </div>
                                        ))}
                                    </div>
                                </details>
                            )}

                            {message.ui_cards && message.ui_cards.length > 0 && (
                                <div className="chat-cards-wrapper">
                                    {message.ui_cards.map((card, cIdx) =>
                                        renderUiCard(card, cIdx)
                                    )}
                                </div>
                            )}
                        </div>
                    ))}

                    {loading && (
                        <div className="message-row assistant-row">
                            <div className="message-avatar assistant">
                                <Bot size={15} />
                            </div>
                            <div className="typing-bubble">
                                <span />
                                <span />
                                <span />
                                <small>Checking menus &amp; tools...</small>
                            </div>
                        </div>
                    )}

                    <div ref={chatEndRef} />
                </div>

                {error && <div className="chat-error">{error}</div>}

                <div className="chat-suggestions" aria-label="Suggested prompts">
                    {SUGGESTIONS.map((s) => {
                        const Icon = s.icon;
                        return (
                            <button
                                key={s.label}
                                type="button"
                                disabled={loading || !token}
                                onClick={() => onInputChange(s.prompt)}
                            >
                                <Icon size={12} /> {s.label}
                            </button>
                        );
                    })}
                </div>

                <form
                    className="chat-input-area"
                    onSubmit={(event) => {
                        event.preventDefault();
                        sendMessage();
                    }}
                >
                    <button
                        type="button"
                        className={`mic-btn ${listening ? "listening" : ""}`}
                        onClick={toggleVoiceInput}
                        disabled={loading || !token}
                        aria-label={listening ? "Stop voice input" : "Start voice input"}
                        title="Voice ordering"
                    >
                        {listening ? <MicOff size={16} /> : <Mic size={16} />}
                    </button>

                    <input
                        value={input}
                        onChange={(event) => onInputChange(event.target.value)}
                        placeholder={
                            listening ? "Listening..." : "Ask Genie what you're craving..."
                        }
                        disabled={loading || tokenLoading || !token}
                    />

                    <button
                        type="submit"
                        disabled={loading || tokenLoading || !token || !input.trim()}
                        aria-label="Send message"
                    >
                        <Send size={17} />
                    </button>
                </form>

                <div className="chat-footer">
                    {tokenLoading
                        ? "Connecting to Twiggy Genie..."
                        : token
                          ? "Powered by Google Gemini · MCP Tools · Saved locally"
                          : "Authentication unavailable. Please refresh."}
                </div>
            </div>
        </div>
    );
}
