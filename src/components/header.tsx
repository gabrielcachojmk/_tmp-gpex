"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { PublicUser } from "@/lib/domain/dto";
import { IconSearch, IconUser, IconWhatsApp } from "./icons";
import { Logo } from "./logo";
import { Avatar, cx } from "./ui";

export function Header({ user }: { user: PublicUser }) {
  const pathname = usePathname();
  const router = useRouter();
  const params = useSearchParams();
  const query = params.get("q") ?? "";
  const [text, setText] = useState(query);
  const [note, setNote] = useState(false);
  const whatsapp = process.env.NEXT_PUBLIC_WHATSAPP_URL || "";

  useEffect(() => {
    setText(query);
  }, [query]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      if (text === query) return;
      const url = text.trim() ? `/pacientes?q=${encodeURIComponent(text.trim())}` : "/pacientes";
      router.replace(url);
    }, 250);
    return () => window.clearTimeout(handle);
  }, [text, query, router]);

  const patientsActive = pathname.startsWith("/pacientes");
  const adminActive = pathname.startsWith("/admin");
  const adminView = user.role === "metodologia";

  async function setView(view: "usuario" | "admin") {
    const response = await fetch("/api/auth/view", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ view }),
    });
    if (!response.ok) return;
    const next = view === "admin" ? "/admin" : pathname.startsWith("/admin") ? "/pacientes" : pathname;
    window.location.assign(next);
  }

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white">
      <div className="flex min-w-0 items-center gap-2 px-4 py-3">
        <Logo />
        <Link href="/pacientes" className={cx("inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold", patientsActive ? "bg-lilac text-primary" : "text-muted")}>
          <IconUser className="h-4 w-4" />
          <span className="hidden sm:inline">Pacientes</span>
        </Link>
        {adminView ? (
          <Link href="/admin" className={cx("hidden rounded-full px-3 py-1.5 text-sm font-semibold sm:inline", adminActive ? "bg-lilac text-primary" : "text-muted")}>
            Metodologia
          </Link>
        ) : null}
        <div className="hidden min-w-0 max-w-xl flex-1 md:block">
          <Search value={text} onChange={setText} />
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {whatsapp ? (
            <a className="btn btn-whatsapp px-3" href={whatsapp} target="_blank" rel="noreferrer">
              <IconWhatsApp className="h-4 w-4" />
              <span className="hidden md:inline">Fale Conosco</span>
            </a>
          ) : (
            <button type="button" className="btn btn-whatsapp px-3" onClick={() => setNote((value) => !value)}>
              <IconWhatsApp className="h-4 w-4" />
              <span className="hidden md:inline">Fale Conosco</span>
            </button>
          )}
          <div className="flex rounded-full border border-line p-0.5" role="group" aria-label="Trocar visão">
            <button type="button" className={cx("rounded-full px-2.5 py-1 text-xs font-semibold sm:px-3", adminView ? "text-muted" : "bg-lilac text-primary")} onClick={() => void setView("usuario")}>
              Usuário
            </button>
            <button type="button" className={cx("rounded-full px-2.5 py-1 text-xs font-semibold sm:px-3", adminView ? "bg-lilac text-primary" : "text-muted")} onClick={() => void setView("admin")}>
              Admin
            </button>
          </div>
          <Link href="/perfil" className="hidden max-w-[9rem] text-right leading-tight lg:block">
            <div className="truncate text-sm font-semibold text-ink">{user.name}</div>
            <div className="text-xs text-muted">meu perfil</div>
          </Link>
          <Link href="/perfil" aria-label="meu perfil">
            <Avatar name={user.name} size="sm" />
          </Link>
        </div>
      </div>
      <div className="px-4 pb-3 md:hidden">
        <Search value={text} onChange={setText} />
      </div>
      {note ? <p className="px-4 pb-3 text-right text-xs text-muted">O WhatsApp do consultório ainda não foi configurado.</p> : null}
    </header>
  );
}

function Search({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label className="relative block">
      <span className="sr-only">Buscar por nome</span>
      <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      <input value={value} onChange={(event) => onChange(event.target.value)} placeholder="Buscar por nome" className="field h-10 min-w-0 rounded-full pl-9" />
    </label>
  );
}
