import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md px-4 py-16 text-center">
      <h1 className="text-xl font-semibold">Não encontramos esta página.</h1>
      <Link href="/pacientes" className="btn btn-primary mt-4">Voltar aos pacientes</Link>
    </main>
  );
}
