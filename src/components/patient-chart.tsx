"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { PatientDTO, TreatmentDTO } from "@/lib/domain/dto";
import { maskPhone } from "@/lib/domain/format";
import { api } from "@/lib/client/api";
import { IconClipboard, IconPencil, IconPlus, IconTrash } from "./icons";
import { PatientModal } from "./patients-screen";
import { PlanWizard } from "./plan-wizard";
import { Avatar, Breadcrumb, Modal } from "./ui";

export function PatientChart({ patient, treatments }: { patient: PatientDTO; treatments: TreatmentDTO[] }) {
  const router = useRouter();
  const [edit, setEdit] = useState(false);
  const [wizard, setWizard] = useState(false);
  const [removing, setRemoving] = useState<TreatmentDTO | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    if (!removing) return;
    setPending(true);
    setError("");
    try {
      await api(`/api/treatments/${removing.id}`, { method: "DELETE" });
      setRemoving(null);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível excluir.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6">
      <Breadcrumb items={[{ href: "/pacientes", label: "Lista" }, { label: patient.name }]} />
      <section className="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
        <Avatar name={patient.name} src={patient.photoUrl} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-2xl font-bold">{patient.name}</h1>
            <button type="button" aria-label="Editar paciente" className="text-primary" onClick={() => setEdit(true)}><IconPencil /></button>
          </div>
          <p className="mt-1 text-sm text-muted">{patient.ageLabel} · {patient.birthLabel}</p>
          <p className="text-sm text-muted">{patient.phone ? maskPhone(patient.phone) : "Sem telefone"}</p>
        </div>
        <button type="button" className="btn bg-lilac text-primary" onClick={() => setWizard(true)}>
          <IconPlus className="h-4 w-4" /> Novo Planejamento
        </button>
      </section>
      <section className="mt-6">
        <h2 className="text-lg font-semibold">Planejamentos</h2>
        <p className="text-sm text-muted">Histórico de planejamentos deste paciente</p>
        <div className="mt-4 grid gap-3">
          {treatments.length === 0 ? <p className="text-sm text-muted">Nenhum planejamento ainda.</p> : treatments.map((treatment) => (
            <article key={treatment.id} className="card relative p-4">
              <Link href={`/pacientes/${patient.id}/planejamentos/${treatment.id}`} className="absolute inset-0 rounded-2xl" aria-label={treatment.label} />
              <div className="relative flex gap-3 pointer-events-none">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-lilac text-primary"><IconClipboard /></span>
                <div>
                  <h3 className="font-bold">{treatment.label}</h3>
                  <p className="text-sm text-muted">Documentação Ortodôntica</p>
                  {treatment.documentation ? (
                    <p className="mt-1 text-[13px] text-muted">{treatment.documentation.dateLabel} · {treatment.documentation.ageLabel} · {treatment.documentation.phaseLabel}</p>
                  ) : null}
                  <p className="text-[13px] text-muted">Criado em {treatment.createdLabel}</p>
                </div>
              </div>
              <button type="button" aria-label="Excluir planejamento" className="absolute right-3 top-3 z-10 text-danger" onClick={() => setRemoving(treatment)}>
                <IconTrash />
              </button>
            </article>
          ))}
        </div>
      </section>
      <PatientModal open={edit} patient={patient} onClose={() => setEdit(false)} />
      <PlanWizard open={wizard} patientId={patient.id} onClose={() => setWizard(false)} />
      <Modal open={Boolean(removing)} title="Excluir planejamento" onClose={() => setRemoving(null)}>
        <p className="text-sm">Tem certeza que deseja excluir este planejamento? Essa ação não pode ser desfeita.</p>
        <FieldErrorText>{error}</FieldErrorText>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="btn btn-secondary" onClick={() => setRemoving(null)}>Cancelar</button>
          <button type="button" className="btn btn-danger" disabled={pending} onClick={remove}>Excluir</button>
        </div>
      </Modal>
    </main>
  );
}

function FieldErrorText({ children }: { children?: string }) {
  if (!children) return null;
  return <p className="mt-3 text-sm text-danger">{children}</p>;
}
