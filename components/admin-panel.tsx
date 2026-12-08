"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  Ban,
  ChevronRight,
  Clock,
  Database,
  Hash,
  MessageCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { ApiError, apiAdminBlockUser, apiAdminChats, apiAdminDisconnect, apiAdminKick, apiAdminLogs, apiAdminStatus, apiAdminUnblockUser, apiAdminUsers, apiWhoami } from "@/lib/api";
import type { AdminUserDto, AuditLogDto, UserDto } from "@/lib/contracts";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

type AdminStats = { users: number; online: number; chats: number; messages: number };
type AdminRuntime = { uptime: number; memory: { rss: number; heapUsed: number; heapTotal: number } };
type AdminChat = { id: number; name: string | null; visibility: string; members: Array<{ userId: number; role: string; user: { name: string; email: string; status: string } }> };
type LogSource = "ALL" | "ADMIN" | "USER" | "SYSTEM";

const sourceStyles: Record<string, { label: string; badge: string; iconBg: string; icon: React.ReactNode }> = {
  ADMIN: {
    label: "Администратор",
    badge: "bg-violet-500/10 text-violet-600 ring-1 ring-inset ring-violet-500/20 dark:text-violet-300",
    iconBg: "bg-violet-500/10 text-violet-600 dark:text-violet-300",
    icon: <ShieldCheck className="size-4" />,
  },
  USER: {
    label: "Пользователь",
    badge: "bg-sky-500/10 text-sky-600 ring-1 ring-inset ring-sky-500/20 dark:text-sky-300",
    iconBg: "bg-sky-500/10 text-sky-600 dark:text-sky-300",
    icon: <UserCog className="size-4" />,
  },
  SYSTEM: {
    label: "Система",
    badge: "bg-amber-500/10 text-amber-600 ring-1 ring-inset ring-amber-500/20 dark:text-amber-300",
    iconBg: "bg-amber-500/10 text-amber-600 dark:text-amber-300",
    icon: <Activity className="size-4" />,
  },
};

const sourceFilters: Array<{ value: LogSource; label: string }> = [
  { value: "ALL", label: "Все" },
  { value: "ADMIN", label: "Админ" },
  { value: "USER", label: "Пользователь" },
  { value: "SYSTEM", label: "Система" },
];

const selectClassName = "h-10 w-full rounded-xl border border-input bg-background px-3 text-sm shadow-sm transition-[border-color,box-shadow] focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40";

export function AdminPanel() {
  const router = useRouter();
  const [user, setUser] = useState<UserDto | null>(null);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [nodeVersion, setNodeVersion] = useState("—");
  const [runtime, setRuntime] = useState<AdminRuntime | null>(null);
  const [logs, setLogs] = useState<AuditLogDto[]>([]);
  const [chats, setChats] = useState<AdminChat[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUserDto[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [chatId, setChatId] = useState("");
  const [targetId, setTargetId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<AuditLogDto | null>(null);
  const [logQuery, setLogQuery] = useState("");
  const [logSource, setLogSource] = useState<LogSource>("ALL");

  const load = useCallback(async () => {
    try {
      const [current, status, logResult, chatResult, userResult] = await Promise.all([
        apiWhoami(),
        apiAdminStatus(),
        apiAdminLogs(),
        apiAdminChats(),
        apiAdminUsers(),
      ]);
      if (current.role !== "ADMIN") {
        router.replace("/chats");
        return;
      }
      setUser(current);
      setStats(status.stats);
      setNodeVersion(status.nodeVersion);
      setRuntime({ uptime: status.uptime, memory: status.memory });
      setLogs(logResult.logs);
      setChats(chatResult.chats);
      setAdminUsers(userResult.users);
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.status === 401) router.replace("/login");
      else setError(requestError instanceof Error ? requestError.message : "Не удалось загрузить панель");
    }
  }, [router]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    let active = true;
    const timeout = setTimeout(() => {
      apiAdminUsers(userSearch).then((result) => {
        if (active) setAdminUsers(result.users);
      }).catch((requestError) => {
        if (active) setError(requestError instanceof Error ? requestError.message : "Не удалось найти пользователей");
      });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [userSearch]);

  async function disconnectUser(userId = Number(targetId)) {
    if (!userId) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiAdminDisconnect(userId);
      setNotice("Сессии пользователя завершены на всех устройствах.");
      await load();
      const userResult = await apiAdminUsers(userSearch);
      setAdminUsers(userResult.users);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось завершить сессию");
    } finally {
      setBusy(false);
    }
  }

  async function toggleUserBlock(target: AdminUserDto) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (target.isBanned) {
        await apiAdminUnblockUser(target.id);
        setNotice(`Доступ пользователя ${target.name} восстановлен.`);
      } else {
        await apiAdminBlockUser(target.id);
        setNotice(`Пользователь ${target.name} заблокирован, все его сессии завершены.`);
      }
      await load();
      const result = await apiAdminUsers(userSearch);
      setAdminUsers(result.users);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось изменить блокировку пользователя");
    } finally {
      setBusy(false);
    }
  }

  async function kickMember() {
    if (!chatId || !targetId) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiAdminKick(Number(chatId), Number(targetId));
      await load();
      setTargetId("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось удалить участника");
    } finally {
      setBusy(false);
    }
  }

  const selectedChat = chats.find((chat) => String(chat.id) === chatId);
  const selectedMember = selectedChat?.members.find((member) => String(member.userId) === targetId);

  const filteredLogs = useMemo(() => {
    const query = logQuery.trim().toLowerCase();
    return logs.filter((log) => {
      if (logSource !== "ALL" && log.source !== logSource) return false;
      if (!query) return true;
      const haystack = [
        log.action,
        formatAuditAction(log.action),
        log.actor?.name,
        log.actor?.email,
        log.entity,
        log.entityId,
        log.ipAddress,
      ].filter(Boolean).join(" ").toLowerCase();
      return haystack.includes(query);
    });
  }, [logs, logQuery, logSource]);

  return (
    <main className="min-h-svh bg-muted/30">
      <div className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-80 bg-[radial-gradient(60%_100%_at_50%_0%,rgba(139,92,246,0.12),transparent)]" />
      <header className="sticky top-0 z-30 border-b bg-background/70 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-8">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-lg shadow-violet-500/25">
              <ShieldCheck className="size-5" />
            </div>
            <div>
              <h1 className="font-semibold leading-tight tracking-tight">Панель администратора</h1>
              <p className="text-[11px] text-muted-foreground">Состояние и аудит Messenger</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button variant="outline" size="sm" onClick={() => router.push("/chats")}>
              <ArrowLeft className="mr-2 size-4" />
              В мессенджер
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-8">
        <section className="animate-in fade-in-0 slide-in-from-bottom-2 flex flex-col gap-4 rounded-2xl border bg-gradient-to-br from-card via-card to-muted/40 p-5 shadow-sm duration-500 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Обзор системы</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {user ? <>Вход выполнен: <span className="font-medium text-foreground">{user.name}</span></> : "Проверяем права доступа…"}
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => { setError(null); void load(); }} disabled={busy}>
            <RefreshCw className={cn("mr-2 size-4", busy && "animate-spin")} />
            Обновить
          </Button>
        </section>

        {(error || notice) && <Toast
          key={`${error ? "error" : "success"}:${error ?? notice}`}
          message={error ?? notice}
          variant={error ? "error" : "success"}
          duration={error ? 6_500 : 4_200}
          onDismiss={() => { setError(null); setNotice(null); }}
        />}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard icon={<Users />} title="Пользователи" value={stats?.users ?? "—"} description={`${stats?.online ?? 0} сейчас онлайн`} accent="from-indigo-500 to-violet-500" iconClass="bg-indigo-500/10 text-indigo-600 dark:text-indigo-300" />
          <StatCard icon={<MessageCircle />} title="Чаты" value={stats?.chats ?? "—"} description="Открытые и закрытые" accent="from-sky-500 to-cyan-500" iconClass="bg-sky-500/10 text-sky-600 dark:text-sky-300" />
          <StatCard icon={<Activity />} title="Сообщения" value={stats?.messages ?? "—"} description="Всего сохранено" accent="from-emerald-500 to-teal-500" iconClass="bg-emerald-500/10 text-emerald-600 dark:text-emerald-300" />
          <StatCard icon={<Database />} title="Состояние" value="Работает" description={`Node.js ${nodeVersion} · ${formatDuration(runtime?.uptime ?? 0)} · Heap ${formatBytes(runtime?.memory.heapUsed ?? 0)}`} accent="from-amber-500 to-orange-500" iconClass="bg-amber-500/10 text-amber-600 dark:text-amber-300" />
        </div>

        <section className="animate-in fade-in-0 overflow-hidden rounded-2xl border bg-card shadow-sm duration-500">
          <SectionHeader
            icon={<Ban className="size-5" />}
            title="Принудительное удаление участника"
            description="Удаление из комнаты или завершение всех активных сессий пользователя"
            className="p-5 pb-4"
          />
          <div className="grid gap-3 px-5 pb-5 md:grid-cols-[1fr_1fr_auto]">
            <select className={selectClassName} value={chatId} onChange={(event) => { setChatId(event.target.value); setTargetId(""); }}>
              <option value="">Выберите чат</option>
              {chats.map((chat) => <option key={chat.id} value={chat.id}>#{chat.id} · {chat.name || "Без названия"}</option>)}
            </select>
            <select className={selectClassName} value={targetId} onChange={(event) => setTargetId(event.target.value)} disabled={!selectedChat}>
              <option value="">Выберите участника</option>
              {selectedChat?.members.map((member) => <option key={member.userId} value={member.userId}>{member.user.name} · {member.user.email} ({member.role})</option>)}
            </select>
            <div className="flex flex-wrap gap-2">
              <Button variant="destructive" disabled={!chatId || !targetId || busy || selectedMember?.role === "OWNER"} onClick={kickMember}>Удалить из чата</Button>
              <Button variant="outline" disabled={!targetId || busy || Number(targetId) === user?.id} onClick={() => disconnectUser()}>Завершить все сессии</Button>
            </div>
          </div>
        </section>

        <section className="animate-in fade-in-0 overflow-hidden rounded-2xl border bg-card shadow-sm duration-500">
          <div className="flex flex-col gap-3 border-b p-5 sm:flex-row sm:items-center sm:justify-between">
            <SectionHeader
              icon={<Users className="size-5" />}
              title="Управление пользователями"
              description="Поиск, завершение сессий и блокировка учётных записей"
            />
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="pl-9" value={userSearch} onChange={(event) => setUserSearch(event.target.value)} placeholder="Имя или email пользователя" />
            </div>
          </div>
          <div className="divide-y">
            {adminUsers.map((adminUser) => (
              <div key={adminUser.id} className="flex flex-col gap-3 p-4 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={adminUser.name} status={adminUser.status} banned={adminUser.isBanned} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium">{adminUser.name}</p>
                      <span className="text-xs text-muted-foreground">#{adminUser.id}</span>
                      {adminUser.role === "ADMIN" && (
                        <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", sourceStyles.ADMIN.badge)}>Админ</span>
                      )}
                    </div>
                    <p className="truncate text-xs text-muted-foreground">{adminUser.email}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {adminUser.isBanned ? `Заблокирован${adminUser.bannedReason ? `: ${adminUser.bannedReason}` : ""}` : adminUser.status === "ONLINE" ? "В сети" : adminUser.status === "AWAY" ? "Отошёл" : "Не в сети"}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Button size="sm" variant="outline" disabled={busy || adminUser.id === user?.id || adminUser.isBanned} onClick={() => disconnectUser(adminUser.id)}>Завершить сессию</Button>
                  {adminUser.role !== "ADMIN" && <Button size="sm" variant={adminUser.isBanned ? "outline" : "destructive"} disabled={busy || adminUser.id === user?.id} onClick={() => toggleUserBlock(adminUser)}>{adminUser.isBanned ? "Разблокировать" : "Заблокировать"}</Button>}
                </div>
              </div>
            ))}
            {!adminUsers.length && <p className="p-8 text-center text-sm text-muted-foreground">Пользователи не найдены</p>}
          </div>
        </section>

        <section className="animate-in fade-in-0 overflow-hidden rounded-2xl border bg-card shadow-sm duration-500">
          <div className="flex flex-col gap-4 border-b p-5">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span className="flex size-9 items-center justify-center rounded-xl bg-muted text-muted-foreground"><Clock className="size-4" /></span>
                <div>
                  <h3 className="font-semibold leading-tight">Журнал событий</h3>
                  <p className="text-xs text-muted-foreground">Последние {logs.length} событий авторизации, сообщений и управления</p>
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap gap-1 rounded-xl bg-muted/60 p-1">
                {sourceFilters.map((filter) => (
                  <button
                    key={filter.value}
                    type="button"
                    onClick={() => setLogSource(filter.value)}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-200",
                      logSource === filter.value
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {filter.label}
                  </button>
                ))}
              </div>
              <div className="relative w-full lg:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input className="pl-9" value={logQuery} onChange={(event) => setLogQuery(event.target.value)} placeholder="Поиск по событиям" />
              </div>
            </div>
          </div>

          <div className="max-h-[560px] overflow-y-auto">
            {filteredLogs.map((log) => {
              const style = sourceStyles[log.source] ?? sourceStyles.SYSTEM;
              return (
                <button
                  key={log.id}
                  type="button"
                  onClick={() => setSelectedLog(log)}
                  className="group flex w-full items-center gap-3 border-b px-5 py-3 text-left transition-colors duration-200 last:border-b-0 hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
                >
                  <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl", style.iconBg)}>{style.icon}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium">{formatAuditAction(log.action)}</p>
                      <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", style.badge)}>{style.label}</span>
                    </div>
                    <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                      <span className="truncate">{log.actor?.name || (log.metadata && typeof log.metadata === "object" && "email" in log.metadata ? String((log.metadata as Record<string, unknown>).email) : "Система")}</span>
                      {log.entity && <><span className="text-border">•</span><span className="shrink-0">{formatEntityName(log.entity)}{log.entityId ? ` #${log.entityId}` : ""}</span></>}
                      <span className="text-border">•</span>
                      <span className="shrink-0 tabular-nums">{formatLogDate(log.createdAt)}</span>
                    </p>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5" />
                </button>
              );
            })}
            {!filteredLogs.length && (
              <div className="flex flex-col items-center gap-2 p-10 text-center text-sm text-muted-foreground">
                <Clock className="size-6 opacity-60" />
                {logs.length ? "Ничего не найдено по фильтру" : "Пока нет записей"}
              </div>
            )}
          </div>
        </section>
      </div>

      {selectedLog && <AuditDetailsModal log={selectedLog} onClose={() => setSelectedLog(null)} />}
    </main>
  );
}

function SectionHeader({ icon, title, description, className }: { icon: React.ReactNode; title: string; description: string; className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <span className="flex size-9 items-center justify-center rounded-xl bg-muted text-muted-foreground">{icon}</span>
      <div>
        <h3 className="font-semibold leading-tight">{title}</h3>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}

function StatCard({ icon, title, value, description, accent, iconClass }: { icon: React.ReactNode; title: string; value: string | number; description: string; accent: string; iconClass: string }) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border bg-card p-5 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md">
      <div className={cn("absolute inset-x-0 top-0 h-1 bg-gradient-to-r opacity-80", accent)} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
          <p className="mt-1 truncate text-xs text-muted-foreground">{description}</p>
        </div>
        <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-105", iconClass)}>{icon}</span>
      </div>
    </div>
  );
}

function Avatar({ name, status, banned }: { name: string; status: string; banned: boolean }) {
  return (
    <span className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-muted to-muted/30 text-sm font-semibold uppercase text-muted-foreground ring-1 ring-border">
      {initials(name)}
      <span
        className={cn(
          "absolute -bottom-0.5 -right-0.5 size-3 rounded-full ring-2 ring-card",
          banned ? "bg-destructive" : status === "ONLINE" ? "bg-emerald-500" : status === "AWAY" ? "bg-amber-500" : "bg-muted-foreground/50",
        )}
      />
    </span>
  );
}

function AuditDetailsModal({ log, onClose }: { log: AuditLogDto; onClose: () => void }) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const style = sourceStyles[log.source] ?? sourceStyles.SYSTEM;
  const metadata = {
    entity: log.entity,
    entityId: log.entityId,
    ...(log.metadata && typeof log.metadata === "object" ? log.metadata as Record<string, unknown> : {}),
    ipAddress: log.ipAddress,
  };

  return (
    <div
      className="animate-in fade-in-0 fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm duration-200 sm:items-center sm:p-6"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="animate-in fade-in-0 zoom-in-95 slide-in-from-bottom-4 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border bg-card shadow-2xl duration-300 sm:rounded-3xl"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Подробности события"
      >
        <div className="flex items-start gap-3 border-b bg-muted/30 p-5">
          <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-2xl", style.iconBg)}>{style.icon}</span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold">{formatAuditAction(log.action)}</h3>
              <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", style.badge)}>{style.label}</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {new Date(log.createdAt).toLocaleString("ru-RU")} · <span className="font-mono">{log.action}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            aria-label="Закрыть"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <InfoItem label="Пользователь" value={log.actor?.name ?? "Система"} sub={log.actor?.email ?? undefined} />
            <InfoItem label="Объект" value={log.entity ? formatEntityName(log.entity) : "—"} sub={log.entityId ? `#${log.entityId}` : undefined} />
            <InfoItem label="Источник" value={style.label} />
            <InfoItem label="IP-адрес" value={log.ipAddress ?? "—"} />
          </dl>

          <div className="rounded-2xl border bg-muted/30 p-4">
            <p className="mb-2 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              <Hash className="size-3.5" />
              Дополнительные данные
            </p>
            {Object.keys(metadata).length ? <AuditValue value={metadata} /> : <p className="text-sm text-muted-foreground">Нет данных</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

function InfoItem({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="rounded-xl border bg-background/60 p-3">
      <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="mt-1 truncate text-sm font-medium">{value}</dd>
      {sub ? <dd className="mt-0.5 truncate text-xs text-muted-foreground">{sub}</dd> : null}
    </div>
  );
}

const auditActions: Record<string, string> = {
  "auth.register": "Регистрация пользователя",
  "auth.login_success": "Успешный вход",
  "auth.login_failed": "Неудачная попытка входа",
  "auth.login_blocked": "Попытка входа заблокированным пользователем",
  "auth.logout": "Выход из аккаунта",
  "user.profile_updated": "Изменение профиля",
  "chat.created": "Создание чата",
  "chat.direct_opened": "Открытие личного диалога",
  "chat.updated": "Изменение настроек чата",
  "chat.deleted": "Удаление чата",
  "chat.left": "Выход из чата",
  "chat.member_removed": "Удаление участника из чата",
  "chat.member_added": "Добавление участника в чат",
  "chat.member_role_changed": "Изменение роли участника",
  "chat.joined_public": "Вступление в открытый чат",
  "chat.joined_by_link": "Вступление по ссылке",
  "chat.invite_created": "Создание приглашения в чат",
  "chat.invite_accepted": "Принятие приглашения в чат",
  "chat.invite_declined": "Отклонение приглашения в чат",
  "chat.left_realtime": "Участник покинул чат",
  "chat.joined_realtime": "Участник открыл чат",
  "message.sent": "Отправка сообщения",
  "message.sent_socket": "Отправка сообщения через соединение",
  "message.edited": "Редактирование сообщения",
  "message.deleted": "Удаление сообщения",
  "message.read": "Прочтение сообщений",
  "message.reaction_added": "Добавление реакции",
  "message.reaction_removed": "Удаление реакции",
  "attachment.uploaded": "Загрузка вложения",
  "attachment.deleted": "Удаление вложения",
  "friend.request_sent": "Отправка заявки в друзья",
  "friend.request_auto_accepted": "Заявка в друзья принята автоматически",
  "friend.request_accepted": "Принятие заявки в друзья",
  "friend.request_declined": "Отклонение заявки в друзья",
  "friend.removed": "Удаление из друзей",
  "admin.user_blocked": "Блокировка пользователя",
  "admin.user_unblocked": "Разблокировка пользователя",
  "admin.user_session_revoked": "Завершение сессий пользователя",
  "admin.chat_member_kicked": "Администратор удалил участника из чата",
  "socket.connected": "Подключение в реальном времени",
  "socket.disconnected": "Отключение от сервера",
  "presence.changed": "Изменение статуса присутствия",
};

function formatAuditAction(action: string) {
  return auditActions[action] ?? action.replace(/[._]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatEntityName(entity: string | null) {
  const names: Record<string, string> = { User: "Пользователь", Chat: "Чат", Message: "Сообщение", Attachment: "Вложение", FriendRequest: "Заявка в друзья", ChatInvite: "Приглашение" };
  return entity ? names[entity] ?? entity : "Событие";
}

function formatLogDate(value: string | Date) {
  return new Date(value).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

const auditFieldNames: Record<string, string> = {
  id: "ID", name: "Название / имя", email: "Email", role: "Роль", status: "Статус", isBanned: "Заблокирован",
  bannedAt: "Дата блокировки", bannedReason: "Причина блокировки", createdAt: "Создано", updatedAt: "Обновлено",
  description: "Описание", visibility: "Доступ", kind: "Тип чата", creatorId: "ID создателя", members: "Участники",
  user: "Пользователь", chat: "Чат", message: "Сообщение", text: "Текст", chatId: "ID чата", fromId: "ID автора",
  from: "Автор", attachments: "Вложения", reactions: "Реакции", fileName: "Имя файла", mimeType: "Тип файла",
  fileSize: "Размер файла", uploaderId: "Загрузил пользователь", uploadedAt: "Загружено", sender: "Отправитель",
  receiver: "Получатель", inviter: "Пригласил", invitee: "Приглашённый", changes: "Изменения", old: "Было",
  new: "Стало", entitySnapshot: "Состояние объекта после действия", deletedEntity: "Удалённый объект", metadata: "Дополнительные данные",
  ipAddress: "IP-адрес", source: "Источник", action: "Событие", entity: "Тип объекта", entityId: "ID объекта",
  reason: "Причина", count: "Количество", emoji: "Эмодзи", targetId: "ID целевого пользователя", textPreview: "Фрагмент текста",
  textLength: "Длина текста", attachmentCount: "Количество вложений", joinedAt: "Дата вступления", userId: "ID пользователя",
};

function AuditValue({ value, depth = 0 }: { value: unknown; depth?: number }) {
  if (value === null || typeof value !== "object") {
    return <span className="break-words">{typeof value === "string" ? JSON.stringify(value) : String(value)}</span>;
  }

  if (Array.isArray(value)) {
    return (
      <details open={depth === 0}>
        <summary className="cursor-pointer select-none font-medium">Массив · {value.length}</summary>
        <div className="ml-3 border-l pl-3">
          {value.map((item, index) => <div key={index} className="py-1"><span className="mr-2 text-muted-foreground">[{index}]</span><AuditValue value={item} depth={depth + 1} /></div>)}
        </div>
      </details>
    );
  }

  const entries = Object.entries(value as Record<string, unknown>);
  return (
    <details open={depth === 0}>
      <summary className="cursor-pointer select-none font-medium">Объект · {entries.length} параметров</summary>
      <dl className="ml-3 border-l pl-3">
        {entries.map(([key, item]) => <div key={key} className="grid grid-cols-[minmax(5rem,auto)_1fr] gap-2 border-t border-border/50 py-1 first:border-0"><dt className="font-medium text-muted-foreground">{auditFieldNames[key] ?? key}</dt><dd className="min-w-0 break-words"><AuditValue value={item} depth={depth + 1} /></dd></div>)}
      </dl>
    </details>
  );
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("");
}

function formatDuration(seconds: number) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return days ? `${days}д ${hours}ч` : hours ? `${hours}ч ${minutes}м` : `${minutes}м`;
}

function formatBytes(bytes: number) {
  return `${(bytes / 1024 / 1024).toFixed(0)} MB`;
}
