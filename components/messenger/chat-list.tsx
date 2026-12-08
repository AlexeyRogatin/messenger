"use client";

import { useRef } from "react";
import { ContextMenu } from "radix-ui";
import { LogOut, MessageCircle, Pencil, Share2, Trash2, UserPlus, Users } from "lucide-react";
import type { ChatDto } from "@/lib/contracts";
import { AvatarImage } from "./shared";
import { formatTime } from "@/lib/format";
import { getChatTitle } from "./utils";

export function SidebarTabButton({
  active,
  onClick,
  icon,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  count?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative flex flex-col items-center gap-1 rounded-lg px-1 py-2 text-[10px] font-medium transition-colors ${
        active ? "bg-primary/10 text-primary shadow-sm" : "text-muted-foreground hover:bg-muted hover:text-foreground"
      }`}
    >
      {icon}
      <span>{label}</span>
      {Boolean(count) && (
        <span className="absolute right-2 top-1 rounded-full bg-primary px-1.5 py-0.5 text-[9px] text-primary-foreground">{count}</span>
      )}
    </button>
  );
}

export function ChatContextMenu({
  chat,
  userId,
  onOpen,
  onEdit,
  onLeave,
  onDelete,
  onShare,
  children,
}: {
  chat: ChatDto;
  userId: number;
  onOpen: () => void;
  onEdit: () => void;
  onLeave: () => void;
  onDelete: () => void;
  onShare: () => void;
  children: React.ReactNode;
}) {
  const membership = chat.members.find((member) => member.userId === userId);
  const canManage = membership?.role === "OWNER" || membership?.role === "ADMIN";
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelLongPress = () => {
    if (longPressTimer.current) clearTimeout(longPressTimer.current);
    longPressTimer.current = null;
  };

  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger asChild>
        <div
          className="contents"
          onPointerDown={(event) => {
            if (event.pointerType === "touch") {
              cancelLongPress();
              const trigger = event.currentTarget;
              const clientX = event.clientX;
              const clientY = event.clientY;
              longPressTimer.current = setTimeout(() => {
                trigger.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX, clientY }));
              }, 550);
            }
          }}
          onPointerUp={cancelLongPress}
          onPointerLeave={cancelLongPress}
          onPointerCancel={cancelLongPress}
        >
          {children}
        </div>
      </ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content className="z-[120] min-w-52 overflow-hidden rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-xl outline-none">
          <ContextMenu.Item onSelect={onOpen} className="flex cursor-default items-center gap-2 rounded-lg px-3 py-2 text-sm outline-none focus:bg-accent">
            <MessageCircle className="size-4" />
            Открыть чат
          </ContextMenu.Item>
          {chat.kind === "GROUP" && (
            <ContextMenu.Item onSelect={onShare} className="flex cursor-default items-center gap-2 rounded-lg px-3 py-2 text-sm outline-none focus:bg-accent">
              <Share2 className="size-4" />
              Поделиться приглашением
            </ContextMenu.Item>
          )}
          {canManage && chat.kind === "GROUP" && (
            <ContextMenu.Item onSelect={onEdit} className="flex cursor-default items-center gap-2 rounded-lg px-3 py-2 text-sm outline-none focus:bg-accent">
              <Pencil className="size-4" />
              Настроить чат
            </ContextMenu.Item>
          )}
          <ContextMenu.Separator className="my-1 h-px bg-border" />
          {membership?.role === "OWNER" ? (
            <ContextMenu.Item onSelect={onDelete} className="flex cursor-default items-center gap-2 rounded-lg px-3 py-2 text-sm text-destructive outline-none focus:bg-destructive/10">
              <Trash2 className="size-4" />
              Удалить чат
            </ContextMenu.Item>
          ) : (
            <ContextMenu.Item onSelect={onLeave} className="flex cursor-default items-center gap-2 rounded-lg px-3 py-2 text-sm text-destructive outline-none focus:bg-destructive/10">
              <LogOut className="size-4" />
              Покинуть чат
            </ContextMenu.Item>
          )}
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}

export function UserContextMenu({
  isFriend,
  canAddFriend = false,
  onMessage,
  onAddFriend,
  onRemoveFriend,
  children,
}: {
  isFriend: boolean;
  canAddFriend?: boolean;
  onMessage?: () => void;
  onAddFriend?: () => void;
  onRemoveFriend?: () => void;
  children: React.ReactNode;
}) {
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelLongPress = () => {
    if (longPressTimer.current) clearTimeout(longPressTimer.current);
    longPressTimer.current = null;
  };

  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger asChild>
        <div
          className="contents"
          onPointerDown={(event) => {
            if (event.pointerType !== "touch") return;
            cancelLongPress();
            const trigger = event.currentTarget;
            const clientX = event.clientX;
            const clientY = event.clientY;
            longPressTimer.current = setTimeout(() => {
              trigger.dispatchEvent(new MouseEvent("contextmenu", {
                bubbles: true,
                cancelable: true,
                clientX,
                clientY,
              }));
            }, 500);
          }}
          onPointerUp={cancelLongPress}
          onPointerLeave={cancelLongPress}
          onPointerCancel={cancelLongPress}
        >
          {children}
        </div>
      </ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content className="z-[120] min-w-52 overflow-hidden rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-xl outline-none">
          {isFriend && onMessage && (
            <ContextMenu.Item onSelect={onMessage} className="flex cursor-default items-center gap-2 rounded-lg px-3 py-2 text-sm outline-none focus:bg-accent">
              <MessageCircle className="size-4" />
              Написать сообщение
            </ContextMenu.Item>
          )}
          {canAddFriend && onAddFriend && (
            <ContextMenu.Item onSelect={onAddFriend} className="flex cursor-default items-center gap-2 rounded-lg px-3 py-2 text-sm outline-none focus:bg-accent">
              <UserPlus className="size-4" />
              Добавить в друзья
            </ContextMenu.Item>
          )}
          {isFriend && onRemoveFriend && (
            <ContextMenu.Item onSelect={onRemoveFriend} className="flex cursor-default items-center gap-2 rounded-lg px-3 py-2 text-sm text-destructive outline-none focus:bg-destructive/10">
              <Users className="size-4" />
              Удалить из друзей
            </ContextMenu.Item>
          )}
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}

export function ChatRow({ chat, userId, active, onClick }: { chat: ChatDto; userId: number; active: boolean; onClick: () => void }) {
  const last = chat.messages?.[0];
  const title = getChatTitle(chat, userId);
  const preview = !last
    ? `${chat.memberCount ?? chat.members.length} участников`
    : last.isSystem
      ? last.text || "Изменился состав участников"
      : `${last.from.name}: ${last.text || (last.attachments.length ? "Вложение" : "Сообщение")}`;
  const avatar = chat.kind === "DIRECT" ? chat.members.find((member) => member.userId !== userId)?.user.avatar ?? null : chat.icon;
  const isUnread = !!last && !last.isSystem && last.fromId !== userId && !last.seenBy.some((reader) => reader.id === userId);

  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors ${active ? "bg-primary/10 ring-1 ring-inset ring-primary/15" : "hover:bg-muted/70"}`}
    >
      <AvatarImage attachment={avatar} label={title} sizeClassName="size-11" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p className={`truncate text-sm ${isUnread ? "font-semibold" : "font-medium"} ${active ? "text-primary" : ""}`}>{title}</p>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="text-[10px] text-muted-foreground">{last ? formatTime(last.createdAt) : ""}</span>
            {isUnread && <span className="size-2 rounded-full bg-primary" aria-label="Непрочитанные сообщения" />}
          </div>
        </div>
        <p className={`mt-1 truncate text-xs ${isUnread ? "font-medium text-foreground" : "text-muted-foreground"}`}>{preview}</p>
      </div>
    </button>
  );
}
