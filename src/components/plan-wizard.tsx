"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PHASES } from "@/lib/domain/catalog";
import { maskDate, toISODate } from "@/lib/domain/format";
import { api } from "@/lib/client/api";
import { IconUpload } from "./icons";
import { FieldError, Modal } from "./ui";

export function PlanWizard({
  open,
  onClose,
  patientId,
  treatmentId,
}: {
  open: boolean;
  onClose: () => void;
  patientId?: string;
  treatmentId?: string;
}) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [date, setDate] = useState("");
  const [phase, setPhase] = useState("PRE");
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setDate("");
    setPhase("PRE");
    setFiles([]);
    setError("");
  }, [open]);

  useEffect(() => {
    const urls = files.map((file) => URL.createObjectURL(file));
    setPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [files]);

  function addFiles(list: FileList | null) {
    if (!list) return;
    setFiles((current) => [...current, ...Array.from(list)]);
  }

  async function create() {
    const iso = toISODate(date);
    if (!iso) return setError("Informe a data da documentação.");
    if (!files.length) return setError("Selecione ao menos uma imagem.");
    setPending(true);
    setError("");
    try {
      const form = new FormData();
      form.set("docDate", iso);
      form.set("phase", phase);
      files.forEach((file) => form.append("files", file));
      if (treatmentId) {
        const created = await api<{ documentationId: string }>(`/api/treatments/${treatmentId}/documentations`, { method: "POST", body: form });
        onClose();
        router.push(`?doc=${created.documentationId}`);
        router.refresh();
      } else if (patientId) {
        const created = await api<{ treatmentId: string }>(`/api/patients/${patientId}/treatments`, { method: "POST", body: form });
        onClose();
        router.push(`/pacientes/${patientId}/planejamentos/${created.treatmentId}`);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível criar.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal open={open} title="Novo Planejamento" onClose={onClose}>
      <div className="mb-5 flex gap-2">
        <span className={`h-1.5 flex-1 rounded-full ${step >= 1 ? "bg-primary" : "bg-line"}`} />
        <span className={`h-1.5 flex-1 rounded-full ${step >= 2 ? "bg-primary" : "bg-line"}`} />
      </div>
      {step === 1 ? (
        <div className="space-y-4">
          <p className="text-sm text-ink">Tudo bem, vamos começar a criar o seu planejamento… Nosso primeiro passo é carregar as IMAGENS da Documentação Ortodôntica.</p>
          <label className="block">
            <span className="label">Data da documentação</span>
            <input className="field" inputMode="numeric" placeholder="dd/mm/aaaa" value={date} onChange={(event) => setDate(maskDate(event.target.value))} />
          </label>
          <label className="block">
            <span className="label">Fase</span>
            <select className="field" value={phase} onChange={(event) => setPhase(event.target.value)}>
              {PHASES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </label>
          <p className="text-[13px] text-muted">Ao continuar, você seleciona e carrega as imagens juntas.</p>
        </div>
      ) : (
        <div>
          <label
            className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-primary/40 bg-lilac/40 px-4 py-8 text-center"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              addFiles(event.dataTransfer.files);
            }}
          >
            <IconUpload className="h-8 w-8 text-primary" />
            <span className="mt-2 text-sm font-medium">Arraste as imagens ou clique para selecionar</span>
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple className="sr-only" onChange={(event) => addFiles(event.target.files)} />
          </label>
          {files.length === 0 ? <p className="mt-3 text-sm text-muted">Nenhuma foto selecionada ainda.</p> : (
            <ul className="mt-3 max-h-48 space-y-2 overflow-auto">
              {files.map((file, index) => (
                <li key={`${file.name}-${index}`} className="flex items-center gap-2 rounded-xl border border-line p-2">
                  {previews[index] ? <img src={previews[index]} alt="" className="h-12 w-12 rounded-lg bg-white object-contain" /> : null}
                  <span className="min-w-0 flex-1 truncate text-sm">{file.name}</span>
                  <button type="button" className="text-xs text-danger" onClick={() => setFiles((current) => current.filter((_, item) => item !== index))}>Remover</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <FieldError>{error}</FieldError>
      <div className="mt-6 flex justify-between gap-2">
        <button type="button" className="btn btn-secondary" onClick={() => (step === 1 ? onClose() : setStep(1))}>Voltar</button>
        {step === 1 ? (
          <button type="button" className="btn btn-primary" onClick={() => {
            if (!toISODate(date)) { setError("Informe a data da documentação."); return; }
            setError("");
            setStep(2);
          }}>Continuar</button>
        ) : (
          <button type="button" className="btn btn-primary" disabled={!files.length || pending} onClick={create}>{pending ? "Criando…" : "Criar tratamento"}</button>
        )}
      </div>
    </Modal>
  );
}
