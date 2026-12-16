"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-md px-4 py-16 text-center">
      <h1 className="text-xl font-semibold">Não foi possível abrir esta tela.</h1>
      <button type="button" className="btn btn-primary mt-4" onClick={reset}>Tentar de novo</button>
    </main>
  );
}
