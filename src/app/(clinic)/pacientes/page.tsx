import { Suspense } from "react";
import { PatientsScreen } from "@/components/patients-screen";
import { listPatients } from "@/lib/server/clinic";

export const dynamic = "force-dynamic";

export default function PatientsPage() {
  const patients = listPatients();
  return (
    <Suspense>
      <PatientsScreen patients={patients} />
    </Suspense>
  );
}
