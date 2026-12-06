import { Suspense } from "react";
import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = {
  title: "Вход — Messenger",
};

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div
          className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground"
          role="status"
          aria-live="polite"
        >
          Загрузка формы входа…
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
