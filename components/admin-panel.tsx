"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Activity, ArrowLeft, Ban, Database, MessageCircle, RefreshCw, ShieldCheck, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { ApiError, apiAdminBlockUser, apiAdminChats, apiAdminDisconnect, apiAdminKick, apiAdminLogs, apiAdminStatus, apiAdminUnblockUser, apiAdminUsers, apiWhoami } from "@/lib/api";
import type { AdminUserDto, AuditLogDto, UserDto } from "@/lib/contracts";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";

type AdminStats = { users: number; online: number; chats: number; messages: number };
type AdminRuntime = { uptime: number; memory: { rss: number; heapUsed: number; heapTotal: number } };
type AdminChat = { id: number; name: string | null; visibility: string; members: Array<{ userId: number; role: string; user: { name: string; email: string; status: string } }> };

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

  async function load() {
    setError(null);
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
  }

  useEffect(() => {
    load();
  }, []);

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

  return (
    <main className="min-h-svh bg-muted/30">
      <header className="flex h-16 items-center justify-between border-b bg-background px-4 sm:px-8">
        <div className="flex items-center gap-3"><div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground"><ShieldCheck className="size-5" /></div><div><h1 className="font-semibold">Панель администратора</h1><p className="text-[11px] text-muted-foreground">Состояние и аудит Messenger</p></div></div>
        <div className="flex items-center gap-2"><ThemeToggle /><Button variant="outline" size="sm" onClick={() => router.push("/chats")}><ArrowLeft className="mr-2 size-4" />В мессенджер</Button></div>
      </header>
      <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-8">
        <div className="flex items-center justify-between"><div><h2 className="text-2xl font-semibold">Обзор системы</h2><p className="mt-1 text-sm text-muted-foreground">{user ? `Вход выполнен: ${user.name}` : "Проверяем права доступа…"}</p></div><Button size="sm" variant="outline" onClick={load}><RefreshCw className="mr-2 size-4" />Обновить</Button></div>
        {(error || notice) && <Toast
          key={`${error ? "error" : "success"}:${error ?? notice}`}
          message={error ?? notice}
          variant={error ? "error" : "success"}
          duration={error ? 6_500 : 4_200}
          onDismiss={() => { setError(null); setNotice(null); }}
        />}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard icon={<Users />} title="Пользователи" value={stats?.users ?? "—"} description={`${stats?.online ?? 0} сейчас онлайн`} />
          <StatCard icon={<MessageCircle className="size-5" />} title="Чаты" value={stats?.chats ?? "—"} description="Открытые и закрытые" />
          <StatCard icon={<Activity />} title="Сообщения" value={stats?.messages ?? "—"} description="Всего сохранено" />
          <StatCard icon={<Database />} title="Состояние" value="Работает" description={`Node.js ${nodeVersion} · ${formatDuration(runtime?.uptime ?? 0)} · Heap ${formatBytes(runtime?.memory.heapUsed ?? 0)}`} />
        </div>
        <section className="rounded-2xl border bg-card p-5">
          <div className="mb-4 flex items-center gap-2"><Ban className="size-5 text-muted-foreground" /><div><h3 className="font-semibold">Принудительное удаление участника</h3><p className="text-xs text-muted-foreground">Удаление из комнаты или завершение всех активных сессий пользователя</p></div></div>
          <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
            <select className="h-10 rounded-md border bg-background px-3 text-sm" value={chatId} onChange={(event) => { setChatId(event.target.value); setTargetId(""); }}><option value="">Выберите чат</option>{chats.map((chat) => <option key={chat.id} value={chat.id}>#{chat.id} · {chat.name || "Без названия"}</option>)}</select>
            <select className="h-10 rounded-md border bg-background px-3 text-sm" value={targetId} onChange={(event) => setTargetId(event.target.value)} disabled={!selectedChat}><option value="">Выберите участника</option>{selectedChat?.members.map((member) => <option key={member.userId} value={member.userId}>{member.user.name} · {member.user.email} ({member.role})</option>)}</select>
            <div className="flex flex-wrap gap-2">
              <Button variant="destructive" disabled={!chatId || !targetId || busy || selectedMember?.role === "OWNER"} onClick={kickMember}>Удалить из чата</Button>
              <Button variant="outline" disabled={!targetId || busy || Number(targetId) === user?.id} onClick={() => disconnectUser()}>Завершить все сессии</Button>
            </div>
          </div>
        </section>
        <section className="overflow-hidden rounded-2xl border bg-card">
          <div className="flex flex-col gap-3 border-b p-5 sm:flex-row sm:items-center sm:justify-between">
            <div><h3 className="font-semibold">Управление пользователями</h3><p className="mt-1 text-xs text-muted-foreground">Поиск, завершение сессий и блокировка учётных записей</p></div>
            <Input className="sm:max-w-xs" value={userSearch} onChange={(event) => setUserSearch(event.target.value)} placeholder="Имя или email пользователя" />
          </div>
          <div className="divide-y">
            {adminUsers.map((adminUser) => <div key={adminUser.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0"><p className="truncate text-sm font-medium">{adminUser.name} <span className="ml-1 text-xs text-muted-foreground">#{adminUser.id}</span></p><p className="truncate text-xs text-muted-foreground">{adminUser.email}</p><p className="mt-1 text-[11px] text-muted-foreground">{adminUser.role === "ADMIN" ? "Администратор" : "Пользователь"} · {adminUser.isBanned ? `Заблокирован${adminUser.bannedReason ? `: ${adminUser.bannedReason}` : ""}` : adminUser.status === "ONLINE" ? "В сети" : adminUser.status === "AWAY" ? "Отошёл" : "Не в сети"}</p></div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={busy || adminUser.id === user?.id || adminUser.isBanned} onClick={() => disconnectUser(adminUser.id)}>Завершить сессию</Button>
                {adminUser.role !== "ADMIN" && <Button size="sm" variant={adminUser.isBanned ? "outline" : "destructive"} disabled={busy || adminUser.id === user?.id} onClick={() => toggleUserBlock(adminUser)}>{adminUser.isBanned ? "Разблокировать" : "Заблокировать"}</Button>}
              </div>
            </div>)}
            {!adminUsers.length && <p className="p-8 text-center text-sm text-muted-foreground">Пользователи не найдены</p>}
          </div>
        </section>
        <section className="overflow-hidden rounded-2xl border bg-card">
          <div className="border-b p-5"><h3 className="font-semibold">Журнал событий</h3><p className="mt-1 text-xs text-muted-foreground">Последние 100 событий авторизации, сообщений и управления</p></div>
          <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-muted/50 text-xs text-muted-foreground"><tr><th className="px-5 py-3 font-medium">Дата</th><th className="px-5 py-3 font-medium">Источник</th><th className="px-5 py-3 font-medium">Событие</th><th className="px-5 py-3 font-medium">Пользователь</th><th className="px-5 py-3 font-medium">Объект</th></tr></thead><tbody className="divide-y">{logs.map((log) => <tr key={log.id}><td className="whitespace-nowrap px-5 py-3 text-xs text-muted-foreground">{new Date(log.createdAt).toLocaleString("ru-RU")}</td><td className="px-5 py-3"><span className="rounded-full bg-muted px-2 py-1 text-[10px]">{formatAuditSource(log.source)}</span></td><td className="px-5 py-3 font-medium">{formatAuditAction(log.action)}</td><td className="px-5 py-3 text-muted-foreground"><div>{log.actor?.name || (log.metadata && typeof log.metadata === "object" && "email" in log.metadata ? String((log.metadata as Record<string, unknown>).email) : "Система")}</div>{log.actor?.email && <div className="text-[11px]">{log.actor.email}</div>}</td><td className="min-w-64 px-5 py-3 align-top text-muted-foreground">{log.entity || log.metadata || log.ipAddress ? (
                <details className="max-w-md rounded-lg border bg-background/60 p-2">
                  <summary className="cursor-pointer select-none text-xs font-medium text-foreground">{formatEntityName(log.entity)}{log.entityId ? ` #${log.entityId}` : ""} · подробности</summary>
                  <div className="mt-2 max-h-72 overflow-auto rounded-md bg-muted p-3 text-[11px] leading-5 text-foreground">
                    <AuditValue value={{ entity: log.entity, entityId: log.entityId, ...(log.metadata && typeof log.metadata === "object" ? log.metadata as Record<string, unknown> : {}), ipAddress: log.ipAddress }} />
                  </div>
                </details>
              ) : <span>—</span>}</td></tr>)}</tbody></table></div>
          {!logs.length && <p className="p-8 text-center text-sm text-muted-foreground">Пока нет записей</p>}
        </section>
      </div>
    </main>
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

function formatAuditSource(source: string) {
  return source === "ADMIN" ? "Администратор" : source === "USER" ? "Пользователь" : "Система";
}

function formatEntityName(entity: string | null) {
  const names: Record<string, string> = { User: "Пользователь", Chat: "Чат", Message: "Сообщение", Attachment: "Вложение", FriendRequest: "Заявка в друзья", ChatInvite: "Приглашение" };
  return entity ? names[entity] ?? entity : "Событие";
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
        <summary className="cursor-pointer font-medium">Массив · {value.length}</summary>
        <div className="ml-3 border-l pl-3">
          {value.map((item, index) => <div key={index} className="py-1"><span className="mr-2 text-muted-foreground">[{index}]</span><AuditValue value={item} depth={depth + 1} /></div>)}
        </div>
      </details>
    );
  }

  const entries = Object.entries(value as Record<string, unknown>);
  return (
    <details open={depth === 0}>
      <summary className="cursor-pointer font-medium">Объект · {entries.length} параметров</summary>
      <dl className="ml-3 border-l pl-3">
        {entries.map(([key, item]) => <div key={key} className="grid grid-cols-[minmax(5rem,auto)_1fr] gap-2 border-t border-border/50 py-1 first:border-0"><dt className="font-medium text-muted-foreground">{auditFieldNames[key] ?? key}</dt><dd className="min-w-0 break-words"><AuditValue value={item} depth={depth + 1} /></dd></div>)}
      </dl>
    </details>
  );
}

function StatCard({ icon, title, value, description }: { icon: React.ReactNode; title: string; value: string | number; description: string }) {
  return <div className="rounded-2xl border bg-card p-4"><div className="mb-3 flex items-center justify-between"><span className="text-sm text-muted-foreground">{title}</span><span className="text-muted-foreground">{icon}</span></div><p className="text-2xl font-semibold">{value}</p><p className="mt-1 text-xs text-muted-foreground">{description}</p></div>;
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

