"use client";

import { useRef, useState } from "react";
import type { ComplaintDTO, ImageDTO, PlanDTO, WorkspaceDTO } from "@/lib/domain/dto";
import { STAGES } from "@/lib/domain/catalog";
import { isQuestionVisible, type AnswerContext } from "@/lib/domain/answers";
import { sexShort } from "@/lib/domain/format";
import { QUESTIONS, type AnswerValue } from "@/lib/domain/questions";
import { api } from "@/lib/client/api";
import { IconCheck, IconChevron, IconPlus } from "../icons";
import { Avatar, Breadcrumb, cx } from "../ui";
import { PlanWizard } from "../plan-wizard";
import { CephPanel } from "./ceph-panel";
import { ImagePanel } from "./image-panel";
import { PlanView } from "./plan-view";
import { QuestionBlock } from "./questions";

type Stage = number | "plano";

export function Workspace({ initial, initialStage }: { initial: WorkspaceDTO; initialStage: Stage }) {
  const [data, setData] = useState(initial);
  const [stage, setStage] = useState<Stage>(initialStage);
  const [answers, setAnswers] = useState(initial.answers);
  const [collapsed, setCollapsed] = useState(true);
  const [wizard, setWizard] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const answersRef = useRef(answers);
  const dirty = useRef(new Set<string>());
  const timers = useRef<Record<string, number>>({});
  answersRef.current = answers;
  const activeDoc = data.documentations.find((doc) => doc.id === data.activeId) ?? data.documentations[0];
  const ctx: AnswerContext = { answers, cephMeanings: Object.fromEntries(data.ceph.rows.filter((row) => row.meaning).map((row) => [row.code, row.meaning])) };

  function patchAnswer(id: string, value: AnswerValue) {
    setAnswers((current) => {
      const next = { ...current, [id]: value };
      answersRef.current = next;
      return next;
    });
    dirty.current.add(id);
    window.clearTimeout(timers.current[id]);
    timers.current[id] = window.setTimeout(() => {
      void persist(id, value);
    }, 700);
  }

  async function persist(id: string, value: AnswerValue) {
    try {
      await api(`/api/documentations/${data.activeId}/answers/${id}`, { method: "PUT", body: JSON.stringify(value) });
      dirty.current.delete(id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível salvar.");
    }
  }

  async function flush() {
    const ids = [...dirty.current];
    ids.forEach((id) => window.clearTimeout(timers.current[id]));
    await Promise.all(ids.map((id) => persist(id, answersRef.current[id])));
  }

  async function loadDoc(id: string) {
    const next = await api<WorkspaceDTO>(`/api/documentations/${id}`);
    setData(next);
    setAnswers(next.answers);
    const url = new URL(window.location.href);
    url.searchParams.set("doc", id);
    window.history.replaceState(null, "", `${url.pathname}?${url.searchParams.toString()}`);
  }

  async function saveStage(mode: "draft" | "complete") {
    if (typeof stage !== "number") return;
    setPending(true);
    setError("");
    try {
      await flush();
      const result = await api<{ progress: WorkspaceDTO["progress"]; plan: PlanDTO }>(`/api/documentations/${data.activeId}/stages/${stage}`, {
        method: "POST",
        body: JSON.stringify({ mode }),
      });
      setData((current) => ({ ...current, progress: result.progress, plan: result.plan }));
      if (mode === "draft") {
        setNotice("Rascunho salvo");
        window.setTimeout(() => setNotice(""), 1600);
        return;
      }
      if (stage < 7) setStage(stage + 1);
      else if (result.plan.unlocked) setStage("plano");
      else setError(`Ainda falta concluir: ${result.plan.missing.join(", ")}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível avançar.");
    } finally {
      setPending(false);
    }
  }

  const questions = typeof stage === "number" ? QUESTIONS.filter((question) => question.stage === stage && isQuestionVisible(question, ctx)) : [];
  const title = stage === "plano" ? "Plano de tratamento" : `${stage}. ${STAGES.find((item) => item.id === stage)?.title ?? ""}`;

  return (
    <main className="px-3 py-4 pb-28 sm:px-4">
      <div className="mx-auto max-w-[1440px]">
        <Breadcrumb items={[{ href: `/pacientes/${data.patient.id}`, label: data.patient.name }, { label: data.treatment.label }]} />
        <div className={cx("grid items-start gap-4", collapsed ? "lg:grid-cols-[240px_minmax(0,1fr)_2.75rem]" : "lg:grid-cols-[240px_minmax(0,1fr)_280px]")}>
          <aside className="card p-3 lg:sticky lg:top-20 lg:max-h-[calc(100vh-8rem)] lg:overflow-auto">
            <div className="flex items-center gap-3">
              <Avatar name={data.patient.name} src={data.patient.photoUrl} size="sm" />
              <div>
                <p className="font-semibold leading-tight">{data.patient.name}</p>
                <p className="text-xs text-muted">{sexShort(data.patient.sex)} · {data.patient.ageLabel}</p>
              </div>
            </div>
            <button type="button" className="btn btn-secondary mt-3 w-full border-dashed" onClick={() => setWizard(true)}>
              <IconPlus className="h-4 w-4" /> Nova documentação
            </button>
            <label className="mt-3 block">
              <span className="sr-only">Documentação ativa</span>
              <select className="field" value={data.activeId} onChange={(event) => void loadDoc(event.target.value)}>
                {data.documentations.map((doc) => <option key={doc.id} value={doc.id}>{doc.selectorLabel}</option>)}
              </select>
            </label>
            <div className="mt-4">
              <p className="px-1 text-xs font-semibold uppercase tracking-wide text-muted">Diagnóstico</p>
              <ol className="mt-2 space-y-1">
                {STAGES.map((item) => {
                  const status = data.progress[item.id] ?? "pending";
                  const current = stage === item.id;
                  return (
                    <li key={item.id}>
                      <button type="button" className="flex w-full items-center gap-2 rounded-lg px-1 py-1.5 text-left" onClick={() => setStage(item.id)}>
                        <span className={cx("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs", current ? "bg-primary font-bold text-white" : status === "complete" ? "bg-lilac text-primary" : "border border-line text-muted")}>
                          {status === "complete" && !current ? <IconCheck className="h-3.5 w-3.5" /> : item.id}
                        </span>
                        <span className={cx("text-sm", current ? "font-bold text-primary" : status === "complete" ? "text-ink" : "text-muted")}>{item.title}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
            <div className="mt-4 border-t border-line pt-3">
              <button type="button" className="w-full text-left" onClick={() => setStage("plano")}>
                <span className={cx("text-sm", stage === "plano" ? "font-bold text-primary" : "font-semibold")}>Análise</span>
                {!data.plan.unlocked ? <span className="mt-1 block text-xs text-muted">Disponível após concluir o Diagnóstico.</span> : null}
              </button>
            </div>
          </aside>

          <section className="min-w-0">
            {stage === "plano" ? (
              <PlanView
                plan={{ ...data.plan, draft: data.plan.draft }}
                onDraft={async (draft, confirm, proposal) => {
                  const result = await api<{ plan: PlanDTO }>(`/api/documentations/${data.activeId}/plan`, { method: "PUT", body: JSON.stringify({ draft, confirm, order: data.plan.order, proposal }) });
                  setData((current) => ({ ...current, plan: result.plan }));
                }}
                onChat={async (text, restart) => {
                  const result = await api<{ plan: PlanDTO }>(`/api/documentations/${data.activeId}/plan/chat`, { method: "POST", body: JSON.stringify({ text, restart }) });
                  setData((current) => ({ ...current, plan: result.plan }));
                }}
                onNotes={async () => {
                  const result = await api<{ plan: PlanDTO }>(`/api/documentations/${data.activeId}/plan/notes`, { method: "POST" });
                  setData((current) => ({ ...current, plan: result.plan }));
                }}
                onOptions={async () => {
                  const result = await api<{ plan: PlanDTO }>(`/api/documentations/${data.activeId}/plan/options`, { method: "POST" });
                  setData((current) => ({ ...current, plan: result.plan }));
                }}
                onReview={async (patch) => {
                  const result = await api<{ plan: PlanDTO }>(`/api/documentations/${data.activeId}/plan/review`, { method: "PUT", body: JSON.stringify(patch) });
                  setData((current) => ({ ...current, plan: result.plan }));
                }}
              />
            ) : stage === 1 ? (
              <CephPanel
                ceph={data.ceph}
                images={data.images}
                onMeasure={async (code, measured) => {
                  const result = await api<{ ceph: WorkspaceDTO["ceph"]; plan: PlanDTO; progress: WorkspaceDTO["progress"] }>(`/api/documentations/${data.activeId}/ceph/measure`, {
                    method: "PUT",
                    body: JSON.stringify({ code, measured, uncertain: false }),
                  });
                  setData((current) => ({ ...current, ceph: result.ceph, plan: result.plan, progress: result.progress }));
                }}
                onMeta={async (cervicalStage, growthDirection) => {
                  await api(`/api/documentations/${data.activeId}/ceph/meta`, { method: "PUT", body: JSON.stringify({ cervicalStage, growthDirection }) });
                  setData((current) => ({ ...current, ceph: { ...current.ceph, cervicalStage, growthDirection } }));
                }}
                onConclusion={async (key, value, isProblem) => {
                  const result = await api<{ ceph: WorkspaceDTO["ceph"]; plan: PlanDTO }>(`/api/documentations/${data.activeId}/ceph/conclusions/${key}`, {
                    method: "PUT",
                    body: JSON.stringify({ value, isProblem }),
                  });
                  setData((current) => ({ ...current, ceph: result.ceph, plan: result.plan }));
                }}
                onRestore={async (key) => {
                  const result = await api<{ ceph: WorkspaceDTO["ceph"]; plan: PlanDTO }>(`/api/documentations/${data.activeId}/ceph/conclusions/${key}/restore`, { method: "POST" });
                  setData((current) => ({ ...current, ceph: result.ceph, plan: result.plan }));
                }}
                onExtract={async (imageId) => {
                  const selected = data.images.find((image) => image.id === imageId);
                  const result = await api<{ ceph: WorkspaceDTO["ceph"]; plan: PlanDTO; images: ImageDTO[] }>(`/api/documentations/${data.activeId}/ceph/extract`, {
                    method: "POST",
                    body: JSON.stringify({ imageId, classify: selected?.classification !== "LATERAL_XRAY" }),
                  });
                  setData((current) => ({ ...current, ceph: result.ceph, plan: result.plan, images: result.images }));
                }}
              />
            ) : (
              <article className="card p-4 sm:p-5">
                <h2 className="text-xl font-semibold">{title}</h2>
                <div className="mt-2">
                  {questions.map((question) => (
                    <QuestionBlock
                      key={question.id}
                      question={question}
                      answer={answers[question.id]}
                      complaints={data.complaints}
                      onChange={(value) => patchAnswer(question.id, value)}
                      onCreateComplaint={async (label) => {
                        try {
                          const created = await api<{ complaint: ComplaintDTO }>("/api/complaints", { method: "POST", body: JSON.stringify({ label }) });
                          setData((current) => ({ ...current, complaints: current.complaints.some((item) => item.id === created.complaint.id) ? current.complaints : [...current.complaints, created.complaint] }));
                          return created.complaint.label;
                        } catch (caught) {
                          setError(caught instanceof Error ? caught.message : "Não foi possível guardar a queixa.");
                          return null;
                        }
                      }}
                    />
                  ))}
                </div>
              </article>
            )}
          </section>

          <ImagePanel
            images={data.images}
            dateLabel={activeDoc?.dateLabel ?? ""}
            documentations={data.documentations}
            activeId={data.activeId}
            collapsed={collapsed}
            onToggle={() => setCollapsed((value) => !value)}
            onChange={(images) => setData((current) => ({ ...current, images }))}
          />
        </div>
      </div>
      <footer className="fixed bottom-0 left-0 right-0 z-30 border-t border-line bg-white/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
          <button type="button" className="btn btn-secondary" disabled={stage === 0} onClick={() => setStage(stage === "plano" ? 7 : Math.max(0, Number(stage) - 1))}>
            <IconChevron left className="h-4 w-4" /> Voltar
          </button>
          <div className="flex items-center gap-2">
            {notice ? <span className="text-xs text-muted">{notice}</span> : null}
            {error ? <span className="max-w-xs text-xs text-danger">{error}</span> : null}
            {stage !== "plano" ? (
              <>
                <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => void saveStage("draft")}>Salvar Rascunho</button>
                <button type="button" className="btn btn-primary" disabled={pending} onClick={() => void saveStage("complete")}>
                  {stage === 7 ? "Salvar e concluir" : "Salvar e Avançar"} <IconChevron className="h-4 w-4" />
                </button>
              </>
            ) : null}
          </div>
        </div>
      </footer>
      <PlanWizard open={wizard} treatmentId={data.treatment.id} onClose={() => setWizard(false)} />
    </main>
  );
}
