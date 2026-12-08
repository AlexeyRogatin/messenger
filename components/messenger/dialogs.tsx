"use client";

import { useEffect } from "react";
import type { FormEvent } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { UserDto } from "@/lib/contracts";
import { cn } from "@/lib/utils";
import { AvatarImage } from "./shared";
import type { ChatVisibility } from "@/lib/contracts";

function Modal({
  onClose,
  disabled,
  children,
  className,
  zIndex = "z-[60]",
}: {
  onClose: () => void;
  disabled?: boolean;
  children: React.ReactNode;
  className?: string;
  zIndex?: string;
}) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !disabled) onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [disabled, onClose]);

  return (
    <div
      className={cn("animate-in fade-in-0 fixed inset-0 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm duration-200", zIndex)}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !disabled) onClose();
      }}
      role="presentation"
    >
      <div className={cn("animate-in fade-in-0 zoom-in-95 flex max-h-[calc(100svh-2rem)] w-full max-w-md flex-col overflow-y-auto rounded-2xl border bg-card shadow-2xl duration-200", className)}>
        {children}
      </div>
    </div>
  );
}

function DialogHeader({ title, subtitle, onClose, disabled }: { title: string; subtitle: string; onClose: () => void; disabled?: boolean }) {
  return (
    <div className="mb-5 flex items-start justify-between gap-3 border-b pb-4">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>
      </div>
      <Button size="icon" variant="ghost" type="button" disabled={disabled} onClick={onClose} aria-label="Закрыть">
        <X className="size-4" />
      </Button>
    </div>
  );
}

function VisibilityChoices({ value, onChange }: { value: ChatVisibility; onChange: (value: ChatVisibility) => void }) {
  const options: Array<{ value: ChatVisibility; title: string; hint: string }> = [
    { value: "PRIVATE", title: "Закрытый", hint: "Только по приглашению" },
    { value: "PUBLIC", title: "Открытый", hint: "Вступление сразу" },
    { value: "REQUEST", title: "По заявке", hint: "После одобрения" },
  ];
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          className={cn(
            "rounded-xl border p-3 text-left transition-colors",
            value === option.value ? "border-primary bg-primary/5 ring-1 ring-primary/20" : "hover:bg-muted/50",
          )}
        >
          <p className="text-sm font-medium">{option.title}</p>
          <p className="mt-1 text-xs text-muted-foreground">{option.hint}</p>
        </button>
      ))}
    </div>
  );
}

export function CreateChatDialog({
  name,
  onNameChange,
  visibility,
  onVisibilityChange,
  creating,
  onSubmit,
  onClose,
}: {
  name: string;
  onNameChange: (value: string) => void;
  visibility: ChatVisibility;
  onVisibilityChange: (value: ChatVisibility) => void;
  creating: boolean;
  onSubmit: (event: FormEvent) => void;
  onClose: () => void;
}) {
  return (
    <Modal onClose={onClose} disabled={creating} className="max-w-lg">
      <form onSubmit={onSubmit} className="p-5 sm:p-6">
        <DialogHeader title="Новый чат" subtitle="Создайте групповой чат" onClose={onClose} />
        <label className="mb-2 block text-sm font-medium" htmlFor="chat-name">Название</label>
        <Input id="chat-name" autoFocus value={name} onChange={(event) => onNameChange(event.target.value)} placeholder="Например, Команда проекта" maxLength={80} />
        <p className="mb-2 mt-4 text-sm font-medium">Тип чата</p>
        <VisibilityChoices value={visibility} onChange={onVisibilityChange} />
        <div className="mt-6 flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onClose}>Отмена</Button>
          <Button type="submit" disabled={!name.trim() || creating}>{creating ? "Создание…" : "Создать чат"}</Button>
        </div>
      </form>
    </Modal>
  );
}

export function EditChatDialog({
  name,
  onNameChange,
  visibility,
  onVisibilityChange,
  saving,
  onSubmit,
  onClose,
}: {
  name: string;
  onNameChange: (value: string) => void;
  visibility: ChatVisibility;
  onVisibilityChange: (value: ChatVisibility) => void;
  saving: boolean;
  onSubmit: (event: FormEvent) => void;
  onClose: () => void;
}) {
  return (
    <Modal onClose={onClose} disabled={saving} className="max-w-lg">
      <form onSubmit={onSubmit} className="p-5 sm:p-6">
        <DialogHeader title="Настройки чата" subtitle="Измените название и доступность" onClose={onClose} disabled={saving} />
        <label className="mb-2 block text-sm font-medium" htmlFor="edit-chat-name">Название</label>
        <Input id="edit-chat-name" autoFocus value={name} onChange={(event) => onNameChange(event.target.value)} maxLength={80} />
        <p className="mb-2 mt-4 text-sm font-medium">Тип чата</p>
        <VisibilityChoices value={visibility} onChange={onVisibilityChange} />
        <p className="mt-3 text-xs text-muted-foreground">
          Ссылку-приглашение можно отправлять напрямую. Для чата по заявке новые участники сначала попадают в список заявок.
        </p>
        <div className="mt-6 flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Отмена</Button>
          <Button type="submit" disabled={!name.trim() || saving}>{saving ? "Сохранение…" : "Сохранить"}</Button>
        </div>
      </form>
    </Modal>
  );
}

export function ProfileSettingsDialog({
  user,
  name,
  onNameChange,
  saving,
  uploadingAvatar,
  onSubmit,
  onClose,
  onPickAvatar,
  onRemoveAvatar,
}: {
  user: UserDto;
  name: string;
  onNameChange: (value: string) => void;
  saving: boolean;
  uploadingAvatar: boolean;
  onSubmit: (event: FormEvent) => void;
  onClose: () => void;
  onPickAvatar: () => void;
  onRemoveAvatar: () => void;
}) {
  const disabled = saving || uploadingAvatar;
  return (
    <Modal onClose={onClose} disabled={disabled}>
      <form onSubmit={onSubmit} className="p-5 sm:p-6">
        <DialogHeader title="Мой профиль" subtitle="Имя и фотография профиля" onClose={onClose} disabled={disabled} />
        <div className="mb-5 flex items-center gap-4">
          <AvatarImage attachment={user.avatar} label={user.name} sizeClassName="size-20" />
          <div className="flex flex-col gap-2">
            <Button type="button" variant="outline" size="sm" disabled={uploadingAvatar} onClick={onPickAvatar}>
              {uploadingAvatar ? "Загрузка…" : user.avatar ? "Изменить фотографию" : "Загрузить фотографию"}
            </Button>
            {user.avatar && (
              <Button type="button" variant="ghost" size="sm" disabled={uploadingAvatar} onClick={onRemoveAvatar}>Удалить фотографию</Button>
            )}
            <p className="text-[11px] text-muted-foreground">PNG, JPEG, WebP, GIF или AVIF · до 10 МБ</p>
          </div>
        </div>
        <label className="mb-2 block text-sm font-medium" htmlFor="profile-name">Имя</label>
        <Input id="profile-name" value={name} onChange={(event) => onNameChange(event.target.value)} maxLength={50} />
        <p className="mt-2 text-xs text-muted-foreground">{user.email}</p>
        <div className="mt-6 flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" disabled={disabled} onClick={onClose}>Закрыть</Button>
          <Button type="submit" disabled={!name.trim() || disabled}>{saving ? "Сохранение…" : "Сохранить"}</Button>
        </div>
      </form>
    </Modal>
  );
}
