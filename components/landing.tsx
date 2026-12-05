"use client";

import { useEffect, useState } from "react";
import { LoaderCircle, MessageCircle, ShieldCheck, Users, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { ApiError, apiLogout, apiWhoami } from "@/lib/api";
import { UserDto } from "@/lib/contracts";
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
      .catch((error) => {
        if (!(error instanceof ApiError) || error.status !== 401) setUser(null);
      })
      .finally(() => setChecking(false));
  }, []);

  async function signOut() {
    setSigningOut(true);
    try {
      await apiLogout();
      setUser(null);
    } finally {
      setSigningOut(false);
    }
  }

  if (checking) {
    return <main className="flex min-h-svh items-center justify-center"><LoaderCircle className="size-6 animate-spin text-muted-foreground" /></main>;
  }

  return (
    <main className="relative flex min-h-svh flex-1 items-center justify-center overflow-hidden px-6 py-16">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(59,130,246,0.16),transparent_55%)]" />
      <div className="absolute right-4 top-4"><ThemeToggle /></div>
      <div className="relative w-full max-w-3xl space-y-8 text-center">
        <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm"><MessageCircle className="size-8" /></div>
        <div className="space-y-3">
          <h1 className="text-5xl font-bold tracking-tight">Messenger</h1>
          <p className="mx-auto max-w-xl text-lg leading-8 text-muted-foreground">Личные и групповые чаты, друзья, приглашения и сообщения в реальном времени.</p>
        </div>
        {user ? (
          <Card className="mx-auto max-w-md text-left">
            <CardHeader>
              <CardTitle>С возвращением, {user.name}</CardTitle>
              <CardDescription>Ваш аккаунт готов к общению</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Button className="flex-1" onClick={() => router.push("/chats")}>Открыть мессенджер</Button>
              <Button variant="outline" disabled={signingOut} onClick={signOut}>{signingOut ? <LoaderCircle className="size-4 animate-spin" /> : "Выйти"}</Button>
            </CardContent>
          </Card>
        ) : (
          <div className="flex flex-wrap justify-center gap-3">
            <Button size="lg" onClick={() => router.push("/login")}>Войти</Button>
            <Button size="lg" variant="outline" onClick={() => router.push("/register")}>Создать аккаунт</Button>
          </div>
        )}
        <div className="grid gap-3 text-left sm:grid-cols-3">
          <Feature icon={<Zap className="size-5" />} title="В реальном времени" text="Мгновенная доставка сообщений через WebSocket" />
          <Feature icon={<Users className="size-5" />} title="Чаты и друзья" text="Заявки в друзья, группы и приглашения" />
          <Feature icon={<ShieldCheck className="size-5" />} title="Контроль доступа" text="Открытые и закрытые чаты с ролями участников" />
        </div>
      </div>
    </main>
  );
}

function Feature({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="mb-3 flex size-9 items-center justify-center rounded-lg bg-muted">{icon}</div>
      <p className="font-medium">{title}</p>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">{text}</p>
    </div>
  );
}
