"use client";

import { useEffect, useId, type ReactNode } from "react";
import { IconX } from "./icons";

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export function Pill({ pressed, children, onClick, className }: { pressed: boolean; children: ReactNode; onClick: () => void; className?: string }) {
  return (
    <button type="button" className={cx("pill", className)} aria-pressed={pressed} onClick={onClick}>
      {children}
    </button>
  );
}

export function Chip({ pressed, children, onClick }: { pressed: boolean; children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" className="chip" aria-pressed={pressed} onClick={onClick}>
      {children}
    </button>
  );
}

export function Avatar({ name, src, size = "md" }: { name: string; src?: string | null; size?: "sm" | "md" | "lg" }) {
  const dim = size === "lg" ? "h-16 w-16 text-xl" : size === "sm" ? "h-9 w-9 text-xs" : "h-12 w-12 text-sm";
  const letters = initials(name);
  if (src) {
    return <img src={src} alt="" className={cx(dim, "rounded-full object-cover bg-lilac")} />;
  }
  return <span className={cx(dim, "inline-flex items-center justify-center rounded-full bg-lilac font-semibold text-primary")}>{letters}</span>;
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Modal({ open, title, onClose, children, wide }: { open: boolean; title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center sm:p-6">
      <button type="button" aria-label="Fechar" className="absolute inset-0 bg-[#3E4A63]/45" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className={cx("relative z-10 max-h-[92vh] w-full overflow-auto rounded-2xl bg-white p-5 shadow-xl sm:p-6", wide ? "max-w-3xl" : "max-w-2xl")}>
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id={titleId} className="text-lg font-semibold text-ink">{title}</h2>
          <button type="button" aria-label="Fechar" className="rounded-lg p-1 text-muted hover:bg-lilac" onClick={onClose}>
            <IconX />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function FieldError({ children }: { children?: string }) {
  if (!children) return null;
  return <p className="mt-1 text-[13px] text-danger">{children}</p>;
}

export function Breadcrumb({ items }: { items: { href?: string; label: string }[] }) {
  return (
    <nav className="mb-4 text-[13px] text-muted">
      {items.map((item, index) => (
        <span key={`${item.label}-${index}`}>
          {index > 0 ? <span className="mx-1.5">›</span> : null}
          {item.href ? <a className="hover:text-primary" href={item.href}>{item.label}</a> : <span className="text-ink">{item.label}</span>}
        </span>
      ))}
    </nav>
  );
}

export function badgeClass(level?: string | null) {
  if (level === "mild") return "badge badge-mild";
  if (level === "moderate") return "badge badge-moderate";
  if (level === "severe") return "badge badge-severe";
  return "badge badge-neutral";
}
