"use client";

import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

export type ToastVariant = "error" | "success" | "info";

type ToastProps = {
  message: string | null;
  variant?: ToastVariant;
  duration?: number;
  onDismiss?: () => void;
};

/** A short-lived notification rendered outside the page layout. */
export function Toast({
  message,
  variant = "info",
  duration = 4_800,
  onDismiss,
}: ToastProps) {
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const onDismissRef = useRef(onDismiss);

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    const timer = setTimeout(() => setMounted(true), 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!message) {
      const timer = setTimeout(() => setVisible(false), 0);
      return () => clearTimeout(timer);
    }

    const showTimer = setTimeout(() => setVisible(true), 0);
    const timeout = window.setTimeout(() => {
      setVisible(false);
      onDismissRef.current?.();
    }, duration);

    return () => {
      clearTimeout(showTimer);
      window.clearTimeout(timeout);
    };
  }, [message, duration]);

  if (!mounted || !message || !visible) return null;

  const Icon = variant === "error" ? AlertCircle : variant === "success" ? CheckCircle2 : Info;
  const tone = variant === "error"
    ? "border-destructive/30 bg-card text-destructive"
    : variant === "success"
      ? "border-emerald-500/25 bg-card text-emerald-700 dark:text-emerald-300"
      : "border-border bg-card text-foreground";

  return createPortal(
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-[200] flex justify-end p-3 sm:p-4"
      style={{
        paddingTop: "max(0.75rem, env(safe-area-inset-top))",
        paddingRight: "max(0.75rem, env(safe-area-inset-right))",
      }}
    >
      <div
        role={variant === "error" ? "alert" : "status"}
        aria-live={variant === "error" ? "assertive" : "polite"}
        className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-xl backdrop-blur-xl animate-[toast-enter_180ms_ease-out] ${tone}`}
      >
        <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p className="min-w-0 flex-1 whitespace-pre-wrap break-words leading-5">{message}</p>
        <button
          type="button"
          aria-label="Закрыть уведомление"
          className="-mr-1 -mt-1 rounded-md p-1 opacity-65 transition-opacity hover:bg-muted hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() => {
            setVisible(false);
            onDismissRef.current?.();
          }}
        >
          <X className="size-4" />
        </button>
      </div>
    </div>,
    document.body,
  );
}
