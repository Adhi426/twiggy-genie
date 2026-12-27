"use client";

import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

export interface ToastMessage {
    id: string;
    type: "success" | "error" | "info";
    text: string;
}

interface ToastContainerProps {
    toasts: ToastMessage[];
    onDismiss: (id: string) => void;
}

export default function ToastContainer({
    toasts,
    onDismiss,
}: ToastContainerProps) {
    if (toasts.length === 0) return null;

    return (
        <div
            className="toast-stack"
            aria-live="polite"
            aria-atomic="false"
        >
            {toasts.map((toast) => (
                <div
                    key={toast.id}
                    className={`toast-item toast-${toast.type}`}
                    role="status"
                >
                    <span className="toast-icon">
                        {toast.type === "success" ? (
                            <CheckCircle2 size={17} />
                        ) : toast.type === "error" ? (
                            <AlertCircle size={17} />
                        ) : (
                            <Info size={17} />
                        )}
                    </span>
                    <span className="toast-text">{toast.text}</span>
                    <button
                        type="button"
                        className="toast-close"
                        onClick={() => onDismiss(toast.id)}
                        aria-label="Dismiss notification"
                    >
                        <X size={14} />
                    </button>
                </div>
            ))}
        </div>
    );
}
