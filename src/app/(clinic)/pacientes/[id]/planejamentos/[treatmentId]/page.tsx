import { notFound } from "next/navigation";
import { Workspace } from "@/components/workspace/workspace";
import { openTreatment } from "@/lib/server/clinic";

export const dynamic = "force-dynamic";

export default async function TreatmentPage({
  params,
  searchParams,
}: {
  params: Promise<{ treatmentId: string }>;
  searchParams: Promise<{ doc?: string; etapa?: string }>;
}) {
  const { treatmentId } = await params;
  const query = await searchParams;
  const data = openTreatment(treatmentId, query.doc);
  if (!data) notFound();
  const initialStage = query.etapa === "plano" ? "plano" : Number(query.etapa ?? 0);
  const stage = initialStage === "plano" || (initialStage >= 0 && initialStage <= 7) ? initialStage : 0;
  return <Workspace initial={data} initialStage={stage} />;
}
