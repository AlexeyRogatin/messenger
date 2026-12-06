"use client";

import { useState } from "react";
import { LoaderCircle, Mail } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { apiLogin, ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { Toast } from "@/components/ui/toast";

export function LoginForm() {
  const searchParams = useSearchParams();
  const justRegistered = searchParams.get("registered") === "1";
  const sessionRevoked = searchParams.get("reason") === "session-revoked";

  const [email, setEmail] = useState(() =>
    justRegistered ? (searchParams.get("email") ?? "") : "",
  );
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [noticeDismissed, setNoticeDismissed] = useState(false);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (!email || !password) {
      setError("Заполните все поля");
      return;
    }

    setLoading(true);
    try {
      await apiLogin({ email: email.trim(), password });
      router.push(searchParams.get("next") || "/chats");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.status === 401 ? "Неверный email или пароль" : err.message);
      } else {
        setError("Не удалось связаться с сервером. Попробуйте ещё раз.");
      }
    } finally {
      setLoading(false);
    }
  }

  const notice = !noticeDismissed
    ? justRegistered
      ? "Аккаунт создан. Теперь войдите в систему."
      : sessionRevoked
        ? "Администратор завершил ваши активные сессии. Войдите снова, чтобы продолжить."
        : null
    : null;

  return (
    <>
    <Card className="w-full">
      <CardHeader className="text-center">
        <CardTitle className="text-xl font-semibold tracking-tight">
          С возвращением!
        </CardTitle>
        <CardDescription>Войдите в свой аккаунт, чтобы продолжить</CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <div className="relative">
              <Input
                id="email"
                name="email"
                type="email"
                placeholder="you@example.com"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={cn("pe-9 py-2")}
              />
              <Mail className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">Пароль</Label>
            <Input
              id="password"
              name="password"
              type="password"
              placeholder="••••••••"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading && <LoaderCircle data-slot="icon" className="animate-spin" />}
            Войти
          </Button>
        </form>
      </CardContent>

      <CardFooter className="justify-center">
        <p className="text-sm text-muted-foreground">
          Нет аккаунта?{" "}
          <a href="/register" className="font-medium text-foreground underline-offset-4 hover:underline">
            Зарегистрируйтесь
          </a>
        </p>
      </CardFooter>
    </Card>
    <Toast
      message={error ?? notice}
      variant={error ? "error" : "success"}
      duration={error ? 6_500 : 4_800}
      onDismiss={() => { setError(null); setNoticeDismissed(true); }}
    />
    </>
  );
}