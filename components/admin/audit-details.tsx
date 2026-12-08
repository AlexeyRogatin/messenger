"use client";

import { useEffect } from "react";
import { Hash, X } from "lucide-react";
import type { AuditLogDto } from "@/lib/contracts";
import { cn } from "@/lib/utils";
import { formatAuditAction, formatEntityName } from "./audit-utils";
import { auditFieldNames } from "./constants";
import { sourceStyles } from "./log-source";

export function AuditDetailsModal({ log, onClose }: { log: AuditLogDto; onClose: () => void }) {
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
