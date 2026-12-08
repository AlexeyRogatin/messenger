"use client";

import { useState } from "react";
import Image from "next/image";
import { CircleHelp, Users } from "lucide-react";
import type { AttachmentDto, UserDto } from "@/lib/contracts";

export function AvatarImage({
  attachment,
  label,
  sizeClassName = "size-9",
  rounded = "rounded-full",
}: {
  attachment: AttachmentDto | null | undefined;
  label: string;
  sizeClassName?: string;
  rounded?: string;
}) {
  const [failedId, setFailedId] = useState<number | null>(null);
  const failed = attachment != null && failedId === attachment.id;

  return (
    <div className={`relative flex ${sizeClassName} shrink-0 items-center justify-center overflow-hidden ${rounded} bg-muted text-sm font-semibold text-muted-foreground`}>
      {attachment && !failed ? (
        <Image
          src={`/api/attachments/${attachment.id}`}
          alt={`Аватар: ${label}`}
          fill
          sizes="64px"
          unoptimized
          className="object-cover"
          onError={() => setFailedId(attachment.id)}
        />
      ) : (
        label.trim().slice(0, 1).toUpperCase() || <Users className="size-5" />
      )}
    </div>
  );
}

export function UserLine({
  name,
  subtitle,
  status,
  avatar,
}: {
  name: string;
  subtitle: string;
  status: UserDto["status"];
  avatar?: AttachmentDto | null;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <div className="relative shrink-0">
        <AvatarImage attachment={avatar} label={name} sizeClassName="size-8" />
        <span
          className={`absolute bottom-0 right-0 size-2.5 rounded-full border-2 border-card ${
            status === "ONLINE" ? "bg-emerald-500" : status === "AWAY" ? "bg-amber-400" : "bg-zinc-400"
          }`}
        />
      </div>
      <div className="min-w-0">
        <p className="truncate text-xs font-medium">{name}</p>
        <p className="truncate text-[10px] text-muted-foreground">{subtitle}</p>
      </div>
    </div>
  );
}

export function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex flex-col items-center px-5 py-12 text-center">
      <div className="mb-3 flex size-11 items-center justify-center rounded-xl bg-muted">
        <CircleHelp className="size-5 text-muted-foreground" />
      </div>
      <p className="text-sm font-medium">{title}</p>
      <p className="mt-1 max-w-[220px] text-xs leading-5 text-muted-foreground">{text}</p>
    </div>
  );
}
