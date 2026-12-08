"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Check, CheckCheck, FileText, Paperclip, Pencil, Trash2, X } from "lucide-react";
import { ContextMenu } from "radix-ui";
import { apiDeleteAttachment, apiUploadAttachment } from "@/lib/api";
import type { AttachmentDto, ChatActivityKind, MessageDto } from "@/lib/contracts";
import { EMOJI_LIST } from "./constants";
import { AvatarImage } from "./shared";
import { formatFileSize, formatTime } from "@/lib/format";

export function MessageBubble({
  message,
  chatId,
  own,
  currentUserId,
  onSave,
  onDelete,
  onReact,
  onActivity,
  onError,
}: {
  message: MessageDto;
  chatId: number;
  own: boolean;
  currentUserId: number;
  onSave: (messageId: number, text: string, attachments: number[]) => Promise<boolean>;
  onDelete: (messageId: number) => void;
  onReact: (messageId: number, emoji: string) => void;
  onActivity: (activity: ChatActivityKind) => void;
  onError: (message: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.text);
  const [saving, setSaving] = useState(false);
  const [editAttachments, setEditAttachments] = useState<AttachmentDto[]>(message.attachments);
  const [newAttachmentIds, setNewAttachmentIds] = useState<number[]>([]);
  const [uploadingEditAttachment, setUploadingEditAttachment] = useState(false);
  const editFileRef = useRef<HTMLInputElement>(null);

  const reactionGroups = message.reactions.reduce<Array<{ emoji: string; count: number; selected: boolean }>>((groups, reaction) => {
    const group = groups.find((item) => item.emoji === reaction.emoji);
    if (group) {
      group.count += 1;
      group.selected ||= reaction.userId === currentUserId;
    } else {
      groups.push({ emoji: reaction.emoji, count: 1, selected: reaction.userId === currentUserId });
    }
    return groups;
  }, []);

  useEffect(() => {
    if (editing) return;
    const timer = setTimeout(() => {
      setDraft(message.text);
      setEditAttachments(message.attachments);
      setNewAttachmentIds([]);
    }, 0);
    return () => clearTimeout(timer);
  }, [editing, message.text, message.attachments]);

  async function submitEdit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    const saved = await onSave(message.id, draft, editAttachments.map((attachment) => attachment.id));
    setSaving(false);
    if (saved) setEditing(false);
  }

  async function addEditAttachments(files: FileList | null) {
    if (!files?.length || uploadingEditAttachment) return;
    setUploadingEditAttachment(true);
    onActivity("choosing_attachment");
    try {
      for (const file of Array.from(files)) {
        if (editAttachments.length >= 10) break;
        const result = await apiUploadAttachment(chatId, file);
        setEditAttachments((current) => [...current, result.attachment]);
        setNewAttachmentIds((current) => [...current, result.attachment.id]);
      }
    } catch (error) {
      onError(error instanceof Error ? error.message : "Не удалось загрузить вложение");
    } finally {
      setUploadingEditAttachment(false);
      onActivity("idle");
    }
  }

  async function cancelEditing() {
    await Promise.allSettled(newAttachmentIds.map((id) => apiDeleteAttachment(id)));
    setEditing(false);
  }

  const edited = Boolean(message.editedAt);

  if (message.isSystem && message.systemEvent) {
    const event = message.systemEvent;
    const fallbackText = event.kind === "MEMBER_ADDED"
      ? event.actorId === event.targetId ? `${event.targetName} присоединился к чату` : `${event.actorName} добавил(а) ${event.targetName} в чат`
      : event.kind === "MEMBER_LEFT"
        ? `${event.targetName} покинул(а) чат`
        : `${event.actorName} удалил(а) ${event.targetName} из чата`;
    return (
      <div className="py-1 text-center">
        <span className="inline-block rounded-full bg-muted/70 px-3 py-1 text-[11px] text-muted-foreground">{message.text || fallbackText}</span>
      </div>
    );
  }

  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger asChild>
        <div className={`flex ${own ? "justify-end" : "justify-start"}`}>
          <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 sm:max-w-[72%] ${own ? "rounded-br-md bg-primary text-primary-foreground shadow-sm" : "rounded-bl-md border bg-card shadow-sm"}`}>
            <div className="mb-1 flex items-center justify-between gap-3">
              {!own && (
                <div className="flex min-w-0 items-center gap-1.5">
                  <AvatarImage attachment={message.from.avatar} label={message.from.name} sizeClassName="size-5" />
                  <p className="truncate pt-0.5 text-[11px] font-semibold text-primary">{message.from.name}</p>
                </div>
              )}
              <div className="ml-auto" />
            </div>

            {editing ? (
              <form onSubmit={submitEdit} className="min-w-52 space-y-2">
                <textarea
                  autoFocus
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  maxLength={10000}
                  rows={Math.min(5, Math.max(2, draft.split("\n").length))}
                  className="w-full resize-y rounded-lg border border-current/20 bg-background/10 p-2 text-sm text-inherit outline-none"
                />
                <div className="space-y-1.5">
                  {editAttachments.map((attachment) => (
                    <div key={attachment.id} className="flex items-center justify-between gap-2 rounded-md bg-background/10 px-2 py-1 text-xs">
                      <span className="truncate">{attachment.fileName}</span>
                      <button
                        type="button"
                        aria-label="Убрать вложение"
                        onClick={() => {
                          setEditAttachments((current) => current.filter((item) => item.id !== attachment.id));
                          if (newAttachmentIds.includes(attachment.id)) {
                            void apiDeleteAttachment(attachment.id);
                            setNewAttachmentIds((current) => current.filter((id) => id !== attachment.id));
                          }
                        }}
                        className="shrink-0 rounded p-1 hover:bg-black/10"
                      >
                        <X className="size-3" />
                      </button>
                    </div>
                  ))}
                  <input
                    ref={editFileRef}
                    type="file"
                    multiple
                    className="hidden"
                    accept="image/*,video/*,audio/*,.pdf,.txt,.zip,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                    onChange={(event) => { void addEditAttachments(event.target.files); event.target.value = ""; }}
                  />
                  <button
                    type="button"
                    disabled={uploadingEditAttachment || editAttachments.length >= 10}
                    onClick={() => {
                      onActivity("choosing_attachment");
                      const handleFocus = () => window.setTimeout(() => onActivity("idle"), 250);
                      window.addEventListener("focus", handleFocus, { once: true });
                      editFileRef.current?.click();
                    }}
                    className="rounded-md px-2 py-1 text-xs hover:bg-black/10 disabled:opacity-50"
                  >
                    <Paperclip className="mr-1 inline size-3" />
                    {uploadingEditAttachment ? "Загрузка…" : "Добавить вложения"}
                  </button>
                </div>
                <div className="flex justify-end gap-1">
                  <button type="button" className="rounded-md px-2 py-1 text-xs hover:bg-black/10" onClick={() => void cancelEditing()}>Отмена</button>
                  <button type="submit" disabled={saving || uploadingEditAttachment || (!draft.trim() && !editAttachments.length)} className="flex items-center gap-1 rounded-md bg-black/10 px-2 py-1 text-xs disabled:opacity-50">
                    <Check className="size-3" />
                    Сохранить
                  </button>
                </div>
              </form>
            ) : (
              <>
                {message.text && <p className="whitespace-pre-wrap break-words text-sm leading-6">{message.text}</p>}
                {message.attachments.map((attachment) => <MessageAttachment key={attachment.id} attachment={attachment} />)}
              </>
            )}

            {reactionGroups.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {reactionGroups.map((reaction) => (
                  <button
                    key={reaction.emoji}
                    type="button"
                    aria-label={`${reaction.emoji}, ${reaction.count} реакций`}
                    aria-pressed={reaction.selected}
                    onClick={() => onReact(message.id, reaction.emoji)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-colors ${reaction.selected ? "border-primary/60 bg-primary/15" : "border-current/15 bg-background/10"}`}
                  >
                    <span>{reaction.emoji}</span>
                    <span>{reaction.count}</span>
                  </button>
                ))}
              </div>
            )}

            <div className={`mt-1 flex items-center justify-end gap-1 text-[9px] ${own ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
              {edited && <span>изменено ·</span>}
              <span>{formatTime(message.createdAt)}</span>
              {own && <CheckCheck className={`size-3 ${message.seenBy.some((reader) => reader.id !== currentUserId) ? "text-sky-300" : ""}`} />}
            </div>
          </div>
        </div>
      </ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content className="z-[120] min-w-48 overflow-hidden rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-xl outline-none">
          {own && !editing && (
            <ContextMenu.Item onSelect={() => setEditing(true)} className="flex cursor-default items-center gap-2 rounded-lg px-3 py-2 text-sm outline-none focus:bg-accent">
              <Pencil className="size-4" />
              Редактировать
            </ContextMenu.Item>
          )}
          {own && (
            <ContextMenu.Item onSelect={() => onDelete(message.id)} className="flex cursor-default items-center gap-2 rounded-lg px-3 py-2 text-sm text-destructive outline-none focus:bg-destructive/10">
              <Trash2 className="size-4" />
              Удалить сообщение
            </ContextMenu.Item>
          )}
          <ContextMenu.Sub onOpenChange={(open) => onActivity(open ? "choosing_emoji" : "idle")}>
            <ContextMenu.SubTrigger className="flex cursor-default items-center justify-between rounded-lg px-3 py-2 text-sm outline-none focus:bg-accent">
              Добавить реакцию <span>›</span>
            </ContextMenu.SubTrigger>
            <ContextMenu.Portal>
              <ContextMenu.SubContent className="z-[130] grid max-h-[min(60dvh,16rem)] w-[min(16rem,calc(100vw-1rem))] grid-cols-8 gap-1 overflow-y-auto overscroll-contain rounded-xl border bg-popover p-2 text-popover-foreground shadow-xl">
                {EMOJI_LIST.map((emoji) => (
                  <ContextMenu.Item key={emoji} onSelect={() => onReact(message.id, emoji)} className="flex size-7 cursor-default items-center justify-center rounded-md text-lg outline-none focus:bg-accent">
                    {emoji}
                  </ContextMenu.Item>
                ))}
              </ContextMenu.SubContent>
            </ContextMenu.Portal>
          </ContextMenu.Sub>
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}

export function MessageAttachment({ attachment }: { attachment: AttachmentDto }) {
  const url = `/api/attachments/${attachment.id}`;

  if (attachment.mimeType.startsWith("image/")) {
    return (
      <a href={url} target="_blank" rel="noreferrer" className="mt-2 block overflow-hidden rounded-xl">
        {/* eslint-disable-next-line @next/next/no-img-element -- attachments are served through an authenticated API route */}
        <img src={url} alt={attachment.fileName} className="max-h-80 max-w-full rounded-xl object-contain" />
      </a>
    );
  }
  if (attachment.mimeType.startsWith("video/")) {
    return <video className="mt-2 max-h-80 max-w-full rounded-xl" controls preload="metadata" src={url} />;
  }
  if (attachment.mimeType.startsWith("audio/")) {
    return (
      <div className="mt-2 min-w-56 rounded-lg bg-background/40 p-2">
        <p className="mb-2 truncate text-xs">{attachment.fileName}</p>
        <audio className="max-w-full" controls preload="metadata" src={url} />
      </div>
    );
  }
  return (
    <a href={url} download={attachment.fileName} className="mt-2 flex items-center gap-2 rounded-lg border border-current/20 px-3 py-2 text-xs underline-offset-2 hover:underline">
      <FileText className="size-4 shrink-0" />
      <span className="max-w-56 truncate">{attachment.fileName}</span>
      <span className="text-[10px] opacity-70">{formatFileSize(attachment.fileSize)}</span>
    </a>
  );
}
