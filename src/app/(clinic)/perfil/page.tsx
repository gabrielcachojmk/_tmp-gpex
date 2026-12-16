"use client";

import { useEffect, useState } from "react";
import type { PublicUser } from "@/lib/domain/dto";
import { Avatar } from "@/components/ui";

export default function ProfilePage() {
  const [user, setUser] = useState<PublicUser | null>(null);
  useEffect(() => {
    void fetch("/api/auth/me").then(async (response) => {
      if (!response.ok) return;
      const data = (await response.json()) as { user: PublicUser };
      setUser(data.user);
    });
  }, []);

  return (
    <main className="mx-auto max-w-lg px-4 py-8">
      <section className="card p-6">
        <div className="flex items-center gap-3">
          <Avatar name={user?.name ?? "Perfil"} />
          <div>
            <h1 className="text-xl font-bold">{user?.name ?? "Meu perfil"}</h1>
            {user?.email ? <p className="text-sm text-muted">{user.email}</p> : null}
          </div>
        </div>
        <p className="mt-4 text-sm">Visão: {user?.role === "metodologia" ? "Admin" : "Usuário"}</p>
      </section>
    </main>
  );
}
