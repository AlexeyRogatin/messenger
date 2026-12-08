"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Smile } from "lucide-react";

import { EMOJI_LIST } from "./constants";

export function EmojiPicker({
  align,
  onSelect,
  onOpenChange,
  buttonClassName = "rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground",
  iconClassName = "size-4",
}: {
  align: "start" | "end";
  onSelect: (emoji: string) => void;
  onOpenChange?: (open: boolean) => void;
  buttonClassName?: string;
  iconClassName?: string;
}) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [position, setPosition] = useState({ top: 8, left: 8, width: 280, height: 240 });

  useEffect(() => {
    const timer = setTimeout(() => setMounted(true), 0);
    return () => clearTimeout(timer);
  }, []);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const bounds = trigger.getBoundingClientRect();
    const viewport = window.visualViewport;
    const viewportLeft = viewport?.offsetLeft ?? 0;
    const viewportTop = viewport?.offsetTop ?? 0;
    const viewportWidth = viewport?.width ?? window.innerWidth;
    const viewportHeight = viewport?.height ?? window.innerHeight;
    const inset = 8;
    const width = Math.max(1, Math.min(304, viewportWidth - inset * 2));
    const height = Math.max(1, Math.min(280, viewportHeight - inset * 2));
    const minLeft = viewportLeft + inset;
    const maxLeft = viewportLeft + viewportWidth - width - inset;
    const preferredLeft = align === "end" ? bounds.right - width : bounds.left;
    const left = Math.max(minLeft, Math.min(maxLeft, preferredLeft));
    const spaceAbove = bounds.top - (viewportTop + inset);
    const spaceBelow = viewportTop + viewportHeight - inset - bounds.bottom;
    const placeAbove = spaceAbove >= Math.min(height, 180) || spaceAbove > spaceBelow;
    const top = placeAbove
      ? Math.max(viewportTop + inset, bounds.top - height - inset)
      : Math.min(viewportTop + viewportHeight - height - inset, bounds.bottom + inset);

    setPosition({ top, left, width, height });
  }, [align]);

  const setPickerOpen = useCallback((next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
  }, [onOpenChange]);

  useEffect(() => {
    if (!open) return;

    updatePosition();
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setPickerOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPickerOpen(false);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    window.visualViewport?.addEventListener("resize", updatePosition);
    window.visualViewport?.addEventListener("scroll", updatePosition);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      window.visualViewport?.removeEventListener("resize", updatePosition);
      window.visualViewport?.removeEventListener("scroll", updatePosition);
    };
  }, [open, updatePosition, setPickerOpen]);

  const menu = open && mounted ? createPortal(
    <div
      ref={menuRef}
      style={{ position: "fixed", top: position.top, left: position.left, width: position.width, height: position.height, maxHeight: "calc(100dvh - 16px)", paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      className="animate-in fade-in-0 zoom-in-95 z-[100] grid grid-cols-8 gap-1 overflow-y-auto overscroll-contain rounded-xl border bg-card p-3 text-foreground shadow-xl duration-150"
    >
      {EMOJI_LIST.map((emoji) => (
        <button
          key={emoji}
          type="button"
          className="rounded-md p-1.5 text-xl transition-colors hover:bg-muted"
          onClick={() => {
            setPickerOpen(false);
            onSelect(emoji);
          }}
        >
          {emoji}
        </button>
      ))}
    </div>,
    document.body,
  ) : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        title="Добавить эмодзи"
        aria-label="Добавить эмодзи"
        aria-expanded={open}
        className={buttonClassName}
        onClick={() => {
          if (!open) updatePosition();
          setPickerOpen(!open);
        }}
      >
        <Smile className={iconClassName} />
      </button>
      {menu}
    </>
  );
}
