"use client";

import { useEffect, useRef, useState } from "react";
import { STAGES } from "@/lib/domain/catalog";
import type { PlanDTO, PlanMessage } from "@/lib/domain/dto";
import { formatLocal } from "@/lib/domain/format";
import { moveProblem, type PlanProblem } from "@/lib/domain/problems";
import { parseProposal, phaseMark, proposalText, PROPOSAL_FALLBACK, type ProposalDoc, type SourceMark, type TreatmentPhase } from "@/lib/domain/proposal";
import { emptyReview, keptIds } from "@/lib/domain/review";

const THINKING = ["Lendo o caso", "Relacionando os achados", "Escrevendo"];
const FIELD = "mt-1 w-full resize-y rounded-xl border border-transparent bg-transparent px-2 py-1.5 text-sm leading-relaxed outline-none hover:border-line focus:border-primary/30 focus:bg-white";
type Step = "lista" | "analise" | "plano";
type ReviewPatch = { considera?: Record<string, boolean>; fora?: Record<string, boolean>; order?: string[]; escolhida?: string };

export function PlanView({
  plan,
  onDraft,
  onChat,
  onNotes,
  onOptions,
  onReview,
}: {
  plan: PlanDTO;
  onDraft: (draft: string, confirm?: boolean, proposal?: unknown) => Promise<void>;
  onChat: (text: string, restart?: boolean) => Promise<void>;
  onNotes: () => Promise<void>;
  onOptions: () => Promise<void>;
  onReview: (patch: ReviewPatch) => Promise<void>;
}) {
  const [step, setStep] = useState<Step>("lista");
  const [text, setText] = useState("");
  const [pending, setPending] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [thinking, setThinking] = useState(0);
  const [sheet, setSheet] = useState<ProposalDoc | null>(null);
  const booted = useRef(false);
  const dirty = useRef(false);
  const lastAssistant = [...plan.messages].reverse().find((item) => item.role === "assistant");
  const lastText = lastAssistant?.text ?? "";
  const proposal = heal(plan.messages, lastText ? parseProposal(lastText) : null);
  const hasProtocol = plan.problems.some((problem) => problem.protocols.length > 0);
  const doc = sheet ?? proposal;
  const review = plan.review ?? emptyReview();
  const kept = keptIds(plan.problems, review);
  const chosen = review.alternativas.find((item) => item.id === review.escolhida) ?? null;
  const planReady = Boolean(chosen && doc && review.planoBase === chosen.id);
  const stale = review.alternativas.length > 0 && review.base.join("\n") !== kept.join("\n");
  const clusters = STAGES.map((stage) => ({ ...stage, items: plan.problems.filter((problem) => problem.stage === stage.id) })).filter((cluster) => cluster.items.length);

  async function run(label: string, task: () => Promise<void>) {
    setPending(label);
    setThinking(0);
    setMessage("");
    try {
      await task();
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Não foi possível concluir.");
    } finally {
      setPending("");
    }
  }

  useEffect(() => {
    if (!plan.unlocked || !plan.problems.length || booted.current) return;
    if (plan.problems.some((problem) => review.notas[problem.id])) return;
    booted.current = true;
    void run("notas", onNotes);
  }, [plan.unlocked, plan.problems, review.notas, onNotes]);

  useEffect(() => {
    if (dirty.current) return;
    setSheet(lastText ? parseProposal(lastText) : null);
  }, [lastText]);

  useEffect(() => {
    if (!pending) return;
    const timer = window.setInterval(() => setThinking((current) => (current + 1) % THINKING.length), 2200);
    return () => window.clearInterval(timer);
  }, [pending]);

  async function store(confirm = false) {
    if (!sheet) return;
    setSaving(true);
    setMessage("");
    dirty.current = false;
    try {
      await onDraft(proposalText(sheet), confirm, sheet);
      if (!confirm) setMessage("Guardado.");
    } catch (caught) {
      dirty.current = true;
      setMessage(caught instanceof Error ? caught.message : "O plano não foi guardado.");
    } finally {
      setSaving(false);
    }
  }

  function edit(next: ProposalDoc) {
    dirty.current = true;
    setSheet(next);
    setMessage("");
  }

  if (!plan.unlocked) {
    return (
      <section className="card p-6">
        <h2 className="text-xl font-semibold">Plano de tratamento</h2>
        <p className="mt-3 text-sm text-muted">Disponível após concluir o Diagnóstico.</p>
        {plan.missing.length ? (
          <ul className="mt-4 list-disc space-y-1 pl-5 text-sm">
            {plan.missing.map((item) => <li key={item}>{item}</li>)}
          </ul>
        ) : null}
      </section>
    );
  }

  const editedAfter = Boolean(plan.confirmedAt && plan.draft !== plan.confirmedText);
  const steps: { id: Step; label: string }[] = [
    { id: "lista", label: "1. Lista de problemas" },
    { id: "analise", label: "2. Análise do caso" },
    { id: "plano", label: "3. Plano" },
  ];

  return (
    <section className="flex h-[calc(100dvh-11.5rem)] min-h-[28rem] flex-col">
      <div className="mb-3 flex flex-wrap gap-2 px-1">
        {steps.map((item) => (
          <button key={item.id} type="button" className={`rounded-full px-3 py-1.5 text-sm ${step === item.id ? "bg-primary font-semibold text-white" : "bg-white text-muted ring-1 ring-line"}`} onClick={() => setStep(item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto px-1 py-2 sm:px-3">
        {pending ? (
          <div className="flex items-center gap-3 text-sm text-muted">
            <span className="flex gap-1" aria-hidden="true">
              <span className="think-dot" />
              <span className="think-dot" />
              <span className="think-dot" />
            </span>
            <span>Pensando · {THINKING[thinking]}</span>
          </div>
        ) : null}
        {step === "lista" ? (
          <ProblemList
            clusters={clusters}
            review={review}
            pending={Boolean(pending)}
            onNotes={() => void run("notas", onNotes)}
            onReview={(patch) => void run("lista", () => onReview(patch))}
          />
        ) : null}
        {step === "analise" ? (
          <CaseAnalysis
            review={review}
            keptCount={kept.length}
            stale={stale}
            pending={Boolean(pending)}
            onOptions={() => void run("opcoes", onOptions)}
            onChoose={(id) => void run("lista", () => onReview({ escolhida: id }))}
            onPlan={() => setStep("plano")}
          />
        ) : null}
        {step === "plano" ? (
          planReady && chosen && doc ? (
            <PlanSheet
              sheet={doc}
              hasProtocol={hasProtocol}
              saving={saving}
              confirmedAt={plan.confirmedAt}
              editedAfter={editedAfter}
              chosen={chosen.titulo}
              onEdit={edit}
              onStore={store}
              onRestart={() => void run("plano", () => onChat("", true))}
            />
          ) : chosen ? (
            <section className="card p-6">
              <h2 className="text-xl font-semibold">Plano de tratamento</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">A via escolhida é {chosen.titulo}. O plano usa os problemas que entram na lista, na hierarquia que você deixou, e o restante do prontuário.</p>
              <button type="button" className="btn btn-primary mt-4 h-9" disabled={Boolean(pending)} onClick={() => void run("plano", () => onChat("", true))}>Gerar o plano</button>
            </section>
          ) : (
            <section className="card p-6">
              <h2 className="text-xl font-semibold">Plano de tratamento</h2>
              <p className="mt-3 text-sm text-muted">Escolha uma alternativa na análise do caso. O plano nasce dessa escolha.</p>
              <button type="button" className="btn btn-secondary mt-4 h-9" onClick={() => setStep("analise")}>Ir para a análise</button>
            </section>
          )
        ) : null}
      </div>
      {message ? <p className={`px-1 pb-2 text-sm ${message === "Guardado." ? "text-muted" : "text-danger"}`}>{message}</p> : null}
      {step === "plano" && planReady ? (
        <form
          className="rounded-2xl border border-line bg-white p-2 shadow-[0_8px_30px_rgba(61,46,122,0.06)]"
          onSubmit={(event) => {
            event.preventDefault();
            if (!text.trim() || pending) return;
            const note = text.trim();
            void run("plano", async () => {
              await onChat(note);
              setText("");
            });
          }}
        >
          <textarea
            className="max-h-36 min-h-12 w-full resize-none border-0 bg-transparent px-2 py-2 text-sm outline-none"
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder="Peça um ajuste. O plano inteiro volta reescrito."
            disabled={Boolean(pending)}
            rows={2}
          />
          <div className="flex justify-end px-1 pb-1">
            <button type="submit" className="btn btn-primary h-9" disabled={Boolean(pending) || !text.trim()}>Enviar</button>
          </div>
        </form>
      ) : null}
    </section>
  );
}

function ProblemList({
  clusters,
  review,
  pending,
  onNotes,
  onReview,
}: {
  clusters: { id: number; title: string; items: PlanProblem[] }[];
  review: PlanDTO["review"];
  pending: boolean;
  onNotes: () => void;
  onReview: (patch: ReviewPatch) => void;
}) {
  const total = clusters.reduce((sum, cluster) => sum + cluster.items.length, 0);
  const missing = clusters.some((cluster) => cluster.items.some((problem) => !review.notas[problem.id]));
  return (
    <div className="space-y-4">
      <section className="card p-4">
        <h2 className="text-xl font-semibold">Diagnóstico e lista de problemas</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">Entram o que foi respondido como sim e o que a cefalometria marcou como problema, agrupado pela etapa do diagnóstico. A nota é deste paciente. Você marca o que considera problema, a ordem dentro do grupo e o que fica fora do plano.</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-primary h-9" disabled={pending || !total} onClick={onNotes}>{missing ? "Ler os problemas neste caso" : "Ler de novo"}</button>
          <span className="text-xs text-muted">{total} na lista</span>
        </div>
      </section>
      {clusters.map((cluster) => (
        <section key={cluster.id} className="card p-4">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-primary">{cluster.title}</h3>
          <ol className="mt-3 space-y-3">
            {cluster.items.map((problem, index) => {
              const considera = review.considera[problem.id] !== false;
              const fora = review.fora[problem.id] === true;
              return (
                <li key={problem.id} className={`rounded-2xl border border-line px-4 py-3 ${considera ? "bg-white" : "bg-[#f7f5fb] opacity-70"}`}>
                  <div className="flex items-start gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-white">{index + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{problem.title}</p>
                      {problem.detail ? <p className="mt-1 text-sm text-muted">{problem.detail}</p> : null}
                      {review.notas[problem.id] ? <p className="mt-3 rounded-xl bg-lilac px-3 py-2 text-sm leading-relaxed">{review.notas[problem.id]}</p> : <p className="mt-3 text-sm text-muted">A leitura deste problema neste caso ainda não foi escrita.</p>}
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" className="btn btn-secondary h-8" disabled={pending || index === 0} onClick={() => onReview({ order: moveProblem([...clusters.flatMap((item) => item.items)], problem.id, -1) })}>Subir</button>
                        <button type="button" className="btn btn-secondary h-8" disabled={pending || index === cluster.items.length - 1} onClick={() => onReview({ order: moveProblem([...clusters.flatMap((item) => item.items)], problem.id, 1) })}>Descer</button>
                        <button type="button" className={`badge ${considera ? "badge-mild" : "badge-neutral"}`} disabled={pending} onClick={() => onReview({ considera: { [problem.id]: !considera } })}>{considera ? "É problema" : "Não considero"}</button>
                        <button type="button" className={`badge ${fora ? "badge-moderate" : "badge-neutral"}`} disabled={pending || !considera} onClick={() => onReview({ fora: { [problem.id]: !fora } })}>{fora ? "Fora do plano" : "Entra no plano"}</button>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
      {!total ? <p className="text-sm text-muted">Nenhum sim e nenhum problema cefalométrico neste diagnóstico.</p> : null}
    </div>
  );
}

function CaseAnalysis({
  review,
  keptCount,
  stale,
  pending,
  onOptions,
  onChoose,
  onPlan,
}: {
  review: PlanDTO["review"];
  keptCount: number;
  stale: boolean;
  pending: boolean;
  onOptions: () => void;
  onChoose: (id: string) => void;
  onPlan: () => void;
}) {
  return (
    <div className="space-y-4">
      <section className="card p-4">
        <h2 className="text-xl font-semibold">Análise do caso</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">As vias usam os {keptCount} problemas que entram no plano, a hierarquia e o restante do prontuário. Uma delas vem marcada como a melhor para este caso. Você escolhe qual levar ao plano.</p>
        <button type="button" className="btn btn-primary mt-3 h-9" disabled={pending || keptCount === 0} onClick={onOptions}>{review.alternativas.length ? "Montar de novo" : "Montar alternativas"}</button>
        {stale ? <p className="mt-3 text-sm text-muted">A lista mudou depois destas vias. Monte de novo para a análise acompanhar a hierarquia atual.</p> : null}
      </section>
      {review.leitura ? <p className="rounded-2xl bg-lilac px-4 py-3 text-sm leading-relaxed">{review.leitura}</p> : null}
      {review.alternativas.map((item) => {
        const selected = item.id === review.escolhida;
        return (
          <article key={item.id} className={`rounded-2xl border bg-white px-4 py-4 ${selected ? "border-primary" : "border-line"}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="text-base font-semibold">{item.titulo}</h3>
              <div className="flex flex-wrap gap-2">
                {item.melhor ? <span className="badge badge-mild">Melhor para este caso</span> : null}
                {selected ? <span className="badge badge-neutral">Escolhida</span> : null}
              </div>
            </div>
            <p className="mt-2 text-sm leading-relaxed">{item.resumo}</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-[#f4f2fa] px-3 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">A favor</p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-sm leading-relaxed">
                  {item.pros.map((pro) => <li key={pro}>{pro}</li>)}
                </ul>
              </div>
              <div className="rounded-xl bg-[#f8f4ee] px-3 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Contra</p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-sm leading-relaxed">
                  {item.contras.map((contra) => <li key={contra}>{contra}</li>)}
                </ul>
              </div>
            </div>
            <button type="button" className="btn btn-secondary mt-3 h-9" disabled={pending || selected} onClick={() => onChoose(item.id)}>{selected ? "Esta é a via do plano" : "Levar esta ao plano"}</button>
          </article>
        );
      })}
      {review.escolhida ? <button type="button" className="btn btn-primary h-9" onClick={onPlan}>Seguir para o plano</button> : null}
    </div>
  );
}

function heal(messages: PlanMessage[], proposal: ProposalDoc | null) {
  if (!proposal || proposal.leitura !== PROPOSAL_FALLBACK) return proposal;
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (!message || message.role !== "assistant") continue;
    const older = parseProposal(message.text);
    if (older && older.leitura !== PROPOSAL_FALLBACK) return { ...proposal, leitura: older.leitura, resumo: proposal.resumo || older.resumo };
  }
  return proposal;
}

function PlanSheet({
  sheet,
  hasProtocol,
  saving,
  confirmedAt,
  editedAfter,
  chosen,
  onEdit,
  onStore,
  onRestart,
}: {
  sheet: ProposalDoc;
  hasProtocol: boolean;
  saving: boolean;
  confirmedAt: string | null;
  editedAfter: boolean;
  chosen: string;
  onEdit: (next: ProposalDoc) => void;
  onStore: (confirm?: boolean) => Promise<void>;
  onRestart: () => void;
}) {
  const marks = sheet.fases.map((phase) => (hasProtocol ? phaseMark(phase.base).kind : "modelo" as const));
  const gpex = marks.filter((kind) => kind === "gpex").length;
  const modelo = marks.filter((kind) => kind === "modelo").length;
  return (
    <article className="overflow-hidden rounded-[28px] border border-line bg-white shadow-[0_24px_70px_rgba(61,46,122,0.1)]">
      <header className="bg-primary px-6 py-6 text-white sm:px-8">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/70">Plano de tratamento</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight">O plano inteiro</h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/80">Via escolhida: {chosen}. O texto segue os problemas que entram no plano.</p>
      </header>
      <div className="space-y-6 bg-[#f7f5fb] px-4 py-6 sm:px-6">
        <section className="rounded-2xl border border-line bg-white px-4 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">Análise geral</p>
          <textarea className={`${FIELD} mt-2 text-[15px]`} rows={4} value={sheet.leitura} onChange={(event) => onEdit({ ...sheet, leitura: event.target.value })} />
        </section>
        <ol className="space-y-4">
          {sheet.fases.map((phase, index) => (
            <li key={`${phase.fase}-${index}`} className="rounded-2xl border border-line bg-white px-4 py-4">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-white">{index + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <input className="min-w-0 flex-1 bg-transparent text-base font-semibold outline-none" value={phase.fase} onChange={(event) => patchPhase(sheet, index, { fase: event.target.value }, onEdit)} />
                    <SourceBadge mark={hasProtocol ? phaseMark(phase.base) : { kind: "modelo", label: "Base do modelo" }} />
                  </div>
                  <input className="mt-1 w-full bg-transparent text-xs font-semibold uppercase tracking-wide text-muted outline-none" value={phase.tempo} placeholder="Tempo" onChange={(event) => patchPhase(sheet, index, { tempo: event.target.value }, onEdit)} />
                </div>
              </div>
              <div className="mt-4 grid gap-3">
                <Field label="Por que neste caso" value={phase.porque} tone="bg-[#f4f2fa]" onChange={(value) => patchPhase(sheet, index, { porque: value }, onEdit)} />
                <Field label="O que fazer" value={phase.fazer} tone="bg-white" onChange={(value) => patchPhase(sheet, index, { fazer: value }, onEdit)} />
                <Field label="Cuidados" value={phase.cuidados} tone="bg-[#f8f4ee]" onChange={(value) => patchPhase(sheet, index, { cuidados: value }, onEdit)} />
              </div>
            </li>
          ))}
        </ol>
        <section className="rounded-2xl bg-lilac px-4 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">Abordagem</p>
          <textarea className={`${FIELD} bg-transparent`} rows={4} value={sheet.resumo} onChange={(event) => onEdit({ ...sheet, resumo: event.target.value })} />
        </section>
        {sheet.emAberto.length ? <p className="px-1 text-[13px] text-muted">Ainda sem protocolo: {sheet.emAberto.join(" · ")}</p> : null}
        {marks.length ? <p className="px-1 text-[13px] leading-relaxed text-muted">Teste da base: {gpex} fases na base de vocês · {modelo} na base do modelo.</p> : null}
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-white px-6 py-4 sm:px-8">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-primary h-9" disabled={saving} onClick={() => void onStore(false)}>{saving ? "Guardando…" : "Guardar"}</button>
          <button type="button" className="btn btn-secondary h-9" disabled={saving} onClick={() => void onStore(true)}>Confirmar plano</button>
          <button type="button" className="btn btn-secondary h-9" disabled={saving} onClick={onRestart}>Refazer</button>
        </div>
        {confirmedAt ? <p className="text-[12px] text-muted">Confirmado em {formatLocal(confirmedAt)}.{editedAfter ? " A proposta mudou depois da confirmação." : ""}</p> : null}
      </footer>
    </article>
  );
}

function Field({ label, value, tone, onChange }: { label: string; value: string; tone: string; onChange: (value: string) => void }) {
  return (
    <label className={`block rounded-xl px-3 py-3 ${tone}`}>
      <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</span>
      <textarea className={FIELD} rows={label === "O que fazer" ? 4 : 2} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function patchPhase(sheet: ProposalDoc, index: number, patch: Partial<TreatmentPhase>, onEdit: (next: ProposalDoc) => void) {
  onEdit({
    ...sheet,
    fases: sheet.fases.map((phase, phaseIndex) => phaseIndex === index ? { ...phase, ...patch } : phase),
  });
}

function SourceBadge({ mark }: { mark: SourceMark }) {
  return <span className={`badge ${mark.kind === "gpex" ? "badge-neutral" : "badge-moderate"}`}>{mark.label}</span>;
}
