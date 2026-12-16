"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { PatientDTO } from "@/lib/domain/dto";
import { maskDate, maskPhone, phoneDigits, toISODate } from "@/lib/domain/format";
import { api } from "@/lib/client/api";
import { IconCalendar, IconPencil, IconPhone, IconPlus, IconDisk } from "./icons";
import { Avatar, FieldError, Modal, Pill } from "./ui";

export function PatientsScreen({ patients }: { patients: PatientDTO[] }) {
  const params = useSearchParams();
  const query = (params.get("q") ?? "").trim().toLowerCase();
  const [text, setText] = useState(params.get("q") ?? "");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<PatientDTO | null>(null);
  const filtered = useMemo(
    () => patients.filter((patient) => patient.name.toLowerCase().includes((text || query).trim().toLowerCase())),
    [patients, text, query],
  );

  useEffect(() => {
    setText(params.get("q") ?? "");
  }, [params]);

  function startCreate() {
    setEditing(null);
    setOpen(true);
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Lista de Pacientes</h1>
        <button type="button" className="btn btn-secondary" onClick={startCreate}>
          <IconPlus className="h-4 w-4" /> Novo Paciente
        </button>
      </div>
      <label className="mb-5 block max-w-md">
        <span className="sr-only">Buscar por nome</span>
        <input className="field" placeholder="Buscar por nome" value={text} onChange={(event) => setText(event.target.value)} />
      </label>
      {patients.length === 0 ? (
        <button type="button" className="card flex w-full max-w-sm flex-col items-start gap-3 p-6 text-left" onClick={startCreate}>
          <strong>Clique para criar um Paciente</strong>
          <span className="btn btn-primary">Começar</span>
        </button>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-muted">Nenhum paciente com esse nome.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((patient) => (
            <article key={patient.id} className="card relative p-4">
              <Link href={`/pacientes/${patient.id}`} className="absolute inset-0 rounded-2xl" aria-label={patient.name} />
              <div className="relative flex gap-3 pointer-events-none">
                <Avatar name={patient.name} src={patient.photoUrl} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="truncate font-bold">{patient.name}</h2>
                  </div>
                  <p className="mt-2 flex items-center gap-2 text-[13px] text-muted">
                    <IconCalendar className="h-4 w-4" /> {patient.ageLabel} · {patient.birthLabel}
                  </p>
                  <p className="mt-1 flex items-center gap-2 text-[13px] text-muted">
                    <IconPhone className="h-4 w-4" /> {patient.phone ? maskPhone(patient.phone) : "Sem telefone"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Editar paciente"
                className="absolute right-3 top-3 z-10 rounded-lg p-1.5 text-primary hover:bg-lilac"
                onClick={() => {
                  setEditing(patient);
                  setOpen(true);
                }}
              >
                <IconPencil className="h-4 w-4" />
              </button>
            </article>
          ))}
        </div>
      )}
      <PatientModal
        open={open}
        patient={editing}
        onClose={() => setOpen(false)}
      />
    </main>
  );
}

export function PatientModal({ open, patient, onClose }: { open: boolean; patient: PatientDTO | null; onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [birth, setBirth] = useState("");
  const [sex, setSex] = useState<"M" | "F" | "">("");
  const [phone, setPhone] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(patient?.name ?? "");
    setBirth(patient ? patient.birthLabel : "");
    setSex(patient?.sex ?? "");
    setPhone(patient?.phone ? maskPhone(patient.phone) : "");
    setFile(null);
    setPreview(patient?.photoUrl ?? null);
    setError("");
    setConfirmDelete(false);
  }, [open, patient]);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function save() {
    setError("");
    if (name.trim().length < 2) return setError("Informe o nome completo.");
    if (!toISODate(birth)) return setError("Informe uma data de nascimento válida.");
    if (sex !== "M" && sex !== "F") return setError("Selecione o sexo.");
    const digits = phoneDigits(phone);
    if (digits && digits.length < 10) return setError("Telefone incompleto.");
    setPending(true);
    try {
      const body = { name, birthDate: toISODate(birth), sex, phone: digits };
      const saved = patient
        ? await api<{ patient: PatientDTO }>(`/api/patients/${patient.id}`, { method: "PATCH", body: JSON.stringify(body) })
        : await api<{ patient: PatientDTO }>("/api/patients", { method: "POST", body: JSON.stringify(body) });
      if (file) {
        const form = new FormData();
        form.set("photo", file);
        await api(`/api/patients/${saved.patient.id}/photo`, { method: "POST", body: form });
      }
      onClose();
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível salvar.");
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    if (!patient) return;
    setPending(true);
    try {
      await api(`/api/patients/${patient.id}`, { method: "DELETE" });
      onClose();
      router.push("/pacientes");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível excluir.");
      setPending(false);
    }
  }

  return (
    <Modal open={open} title={patient ? "Editar paciente" : "Criar Novo Paciente"} onClose={onClose} wide>
      {confirmDelete ? (
        <div>
          <p className="text-sm text-ink">Tem certeza que deseja excluir este paciente? Essa ação não pode ser desfeita.</p>
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" className="btn btn-secondary" onClick={() => setConfirmDelete(false)}>Cancelar</button>
            <button type="button" className="btn btn-danger" onClick={remove} disabled={pending}>Excluir</button>
          </div>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-[180px_1fr]">
          <label className="mx-auto flex h-36 w-36 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-full border border-dashed border-line bg-lilac text-center text-xs text-muted">
            {preview ? <img src={preview} alt="" className="h-full w-full object-cover" /> : <span className="px-4">Clique para adicionar a foto do paciente</span>}
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
          </label>
          <div className="space-y-4">
            <label className="block">
              <span className="label">Nome (completo)</span>
              <input className="field" value={name} onChange={(event) => setName(event.target.value)} />
            </label>
            <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <label className="block">
                <span className="label">Data de Nascimento</span>
                <input className="field" inputMode="numeric" placeholder="dd/mm/aaaa" value={birth} onChange={(event) => setBirth(maskDate(event.target.value))} />
              </label>
              <div>
                <span className="label">Sexo</span>
                <div className="flex gap-2">
                  <Pill pressed={sex === "M"} onClick={() => setSex("M")}>Masculino</Pill>
                  <Pill pressed={sex === "F"} onClick={() => setSex("F")}>Feminino</Pill>
                </div>
              </div>
            </div>
            <label className="block">
              <span className="label">Telefone</span>
              <span className="flex items-center gap-2 rounded-xl border border-line px-3">
                <span aria-hidden>🇧🇷</span>
                <input className="h-10 w-full bg-transparent text-sm outline-none" placeholder="(00) 00000-0000" value={phone} onChange={(event) => setPhone(maskPhone(event.target.value))} />
              </span>
            </label>
            <FieldError>{error}</FieldError>
          </div>
          <div className="flex items-center justify-between gap-2 md:col-span-2">
            {patient ? (
              <button type="button" className="text-sm font-semibold text-danger" onClick={() => setConfirmDelete(true)}>Excluir paciente</button>
            ) : <span />}
            <div className="flex gap-2">
              <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
              <button type="button" className="btn btn-primary" onClick={save} disabled={pending}>
                <IconDisk className="h-4 w-4" /> {pending ? "Salvando…" : "Salvar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
