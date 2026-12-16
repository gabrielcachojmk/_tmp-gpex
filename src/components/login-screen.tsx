"use client";

import { useState } from "react";
import { Logo } from "./logo";
import { IconClipboard, IconLock, IconUser } from "./icons";

export function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      setError(data.error || "Não foi possível entrar.");
      setPending(false);
      return;
    }
    window.location.href = "/pacientes";
  }

  return (
    <main className="min-h-screen bg-canvas px-4 py-8 lg:grid lg:grid-cols-2 lg:items-center lg:gap-8 lg:px-12">
      <section className="card mx-auto w-full max-w-md p-6 sm:p-8">
        <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-white">
          <IconLock />
        </div>
        <h1 className="text-2xl font-bold text-ink">Entrar no GPEX</h1>
        <p className="mt-1 text-sm text-muted">Acesse o fluxo clínico do consultório.</p>
        <form className="mt-6 space-y-4" onSubmit={submit}>
          <label className="block">
            <span className="label">Email</span>
            <input className="field" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>
          <label className="block">
            <span className="label">Senha</span>
            <input className="field" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </label>
          <button className="btn btn-primary w-full" type="submit" disabled={pending}>{pending ? "Entrando…" : "Entrar"}</button>
          {error ? <p className="text-sm text-danger">{error}</p> : null}
        </form>
      </section>
      <section className="card mx-auto mt-6 hidden w-full max-w-xl p-8 lg:block">
        <Logo href="/login" />
        <span className="mt-6 inline-flex rounded-full bg-lilac px-3 py-1 text-xs font-semibold text-primary">Planejamento guiado</span>
        <h2 className="mt-4 text-3xl font-bold leading-tight text-ink">Pacientes, documentação e análise cefalométrica no mesmo painel.</h2>
        <div className="mt-8 grid gap-3">
          <Mini icon={<IconUser />} title="Documentação" text="Imagens da fase reunidas no caso." />
          <Mini icon={<IconLock />} title="Cefalometria" text="Medidas conferidas com o desvio calculado." />
          <Mini icon={<IconClipboard />} title="Tratamentos" text="Problemas e protocolos no plano." />
        </div>
      </section>
    </main>
  );
}

function Mini({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line px-3 py-3">
      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-lilac text-primary">{icon}</span>
      <p className="text-sm"><strong className="font-semibold">{title}.</strong> <span className="text-muted">{text}</span></p>
    </div>
  );
}
