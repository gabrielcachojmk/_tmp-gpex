import { Suspense } from "react";
import { Header } from "@/components/header";
import { requirePageUser } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

export default async function ClinicLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  return (
    <>
      <Suspense fallback={<div className="h-16 border-b border-line bg-white" />}>
        <Header user={user} />
      </Suspense>
      {children}
    </>
  );
}
