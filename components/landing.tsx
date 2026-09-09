"use client";

import { useEffect, useState } from "react";
import {
  LoaderCircle,
  LogIn,
  MessageCircle,
  UserPlus,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { apiLogout, apiWhoami, ApiError, UserDto } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ThemeToggle } from "@/components/theme-toggle";

export function Landing() {
  const [user, setUser] = useState<UserDto | null>(null);
  const [checking, setChecking] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const router = useRouter();

  useEffect(() => {
    apiWhoami()
      .then(setUser)
      .catch((err) => {
        if (!(err instanceof ApiError) || err.status !== 401) {
          setUser(undefined as unknown as UserDto);
        }
      })
      .finally(() => setChecking(false));
  }, []);

  async function signOut() {
    setSigningOut(true);
    try {
      await apiLogout();
    } finally {
      setUser(null);
      setSigningOut(false);
      router.push("/");
    }
  }

  if (checking) {
    return (
      <main className="flex min-h-svh flex-1 flex-col items-center justify-center">
        <LoaderCircle data-slot="icon" className="size-6 animate-spin text-muted-foreground" />
      </main>
    );
  }

  return (
    <main className="relative flex min-h-svh flex-1 flex-col items-center justify-center overflow-hidden px-6">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(59,130,246,0.15),transparent_55%)]" />

      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>

      <div className="w-full max-w-2xl space-y-6 text-center">
        <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
          <MessageCircle className="size-8" />
        </div>

        <h1 className="text-5xl font-bold tracking-tight">Messenger</h1>
        <p className="text-xl leading-8 text-muted-foreground">
          Чат-приложение с сообщениями в реальном времени: авторизация, чаты,
          файлы и события через WebSocket.
        </p>

        {user && user.id ? (
          <Card className="mx-auto w-full max-w-md">
            <CardHeader className="text-center">
              <CardTitle>Вы вошли как {user.name}</CardTitle>
              <CardDescription>
                Статус:{" "}
                {user.status === "ONLINE"
                  ? "в сети"
                  : user.status === "AWAY"
                    ? "отошёл"
                    : "не в сети"}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col items-center gap-4">
              <Button variant="secondary" asChild>
                <a href="/login" className="text-[13px]">Мой мессенджер — скоро</a>
              </Button>
              <Button variant="outline" onClick={signOut} disabled={signingOut}>
                {signingOut && <LoaderCircle data-slot="icon" className="animate-spin" />}
                Выйти
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="flex flex-col items-center gap-4 sm:flex-row">
            <Button size="lg" asChild>
              <a href="/login" className="w-full">
                <LogIn data-slot="icon" />
                Войти
              </a>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <a href="/register" className="w-full">
                <UserPlus data-slot="icon" />
                Зарегистрироваться
              </a>
            </Button>
          </div>
        )}
      </div>
    </main>
  );
}