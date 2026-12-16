import { redirect } from "next/navigation";
import { AdminScreen } from "@/components/admin-screen";
import { requirePageUser } from "@/lib/server/auth";
import { adminState } from "@/lib/server/admin";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await requirePageUser();
  if (user.role !== "metodologia") redirect("/pacientes");
  return <AdminScreen state={adminState()} />;
}
