import { notFound } from "next/navigation";
import { PatientChart } from "@/components/patient-chart";
import { HttpError } from "@/lib/server/http";
import { patientChart } from "@/lib/server/clinic";

export const dynamic = "force-dynamic";

export default async function PatientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const data = patientChart(id);
    return <PatientChart patient={data.patient} treatments={data.treatments} />;
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) notFound();
    throw error;
  }
}
