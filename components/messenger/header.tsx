"use client";

import { LogOut, MessageCircle, ShieldCheck } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import type { UserDto } from "@/lib/contracts";
import { AvatarImage } from "./shared";

export function MessengerHeader({
  user,
  connected,
  loggingOut,
  onOpenProfile,
  onSignOut,
  onOpenAdmin,
}: {
  user: UserDto;
  connected: boolean;
  loggingOut: boolean;
  onOpenProfile: () => void;
  onSignOut: () => void;
  onOpenAdmin: () => void;
}) {
  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b bg-card/60 px-4 backdrop-blur sm:px-6">
      <div className="flex items-center gap-3">
        <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm"><MessageCircle className="size-5" /></div>
        <div className="leading-tight">
          <p className="font-semibold">Messenger</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <span className={`size-1.5 rounded-full ${connected ? "bg-emerald-500" : "bg-amber-500"}`} />
            {connected ? "Обновления в реальном времени" : "Переподключение к серверу…"}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        {user.role === "ADMIN" && <Button variant="ghost" size="sm" onClick={onOpenAdmin}><ShieldCheck className="mr-2 size-4" />Админ</Button>}
        <ThemeToggle />
        <div className="flex items-center gap-2 border-l pl-3">
          <button type="button" title="Настройки профиля" onClick={onOpenProfile} className="rounded-full outline-none ring-offset-background transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring">
            <AvatarImage attachment={user.avatar} label={user.name} sizeClassName="size-9" />
          </button>
          <div className="flex min-w-0 flex-col">
            <button type="button" onClick={onOpenProfile} className="max-w-32 truncate text-left text-sm font-medium hover:text-primary" title="Изменить профиль">{user.name}</button>
            <span className="hidden h-5 text-[10px] text-muted-foreground sm:block">{user.status === "ONLINE" ? "В сети" : user.status === "AWAY" ? "Отошёл" : "Не в сети"}</span>
          </div>
        </div>
        <Button size="icon" variant="ghost" aria-label="Выйти" onClick={onSignOut} disabled={loggingOut}><LogOut className="size-4" /></Button>
      </div>
    </header>
  );
}
