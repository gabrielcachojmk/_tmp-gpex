"use client";

import { useMemo, useState } from "react";
import type { ComplaintDTO } from "@/lib/domain/dto";
import { visibleDetails } from "@/lib/domain/answers";
import { angleSummary, type AnswerValue, type DetailValue, type QuestionDef } from "@/lib/domain/questions";
import { Chip, Pill } from "../ui";

export function QuestionBlock({
  question,
  answer,
  complaints,
  onChange,
  onCreateComplaint,
}: {
  question: QuestionDef;
  answer: AnswerValue | undefined;
  complaints: ComplaintDTO[];
  onChange: (value: AnswerValue) => void;
  onCreateComplaint: (label: string) => Promise<string | null>;
}) {
  const details = visibleDetails(question, answer);
  function update(partial: AnswerValue) {
    onChange({ ...answer, ...partial, details: partial.details ?? answer?.details });
  }
  function setDetail(id: string, value: DetailValue) {
    onChange({ ...answer, details: { ...answer?.details, [id]: value } });
  }

  return (
    <div className="border-b border-line py-4 last:border-b-0">
      <div className="flex gap-3">
        <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-primary" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ink">{question.prompt}</p>
          {question.hint ? <p className="mt-1 text-[13px] text-muted">{question.hint}</p> : null}
          <div className="mt-3 space-y-3">
            {question.kind === "yesno" ? (
              <div className="flex flex-wrap gap-2">
                <Pill pressed={answer?.yn === "NAO"} onClick={() => update({ yn: "NAO" })}>{question.ynLabels?.nao ?? "NÃO"}</Pill>
                <Pill pressed={answer?.yn === "SIM"} onClick={() => update({ yn: "SIM" })}>{question.ynLabels?.sim ?? "SIM"}</Pill>
              </div>
            ) : null}
            {question.kind === "choice" ? (
              <div className="flex flex-wrap gap-2">
                {question.options?.map((option) => (
                  <Pill key={option.id} pressed={answer?.choice === option.id} onClick={() => update({ choice: option.id })}>{option.label}</Pill>
                ))}
              </div>
            ) : null}
            {question.kind === "selects" ? (
              <div className={question.layout === "band" ? "grid gap-3 rounded-xl bg-lilac p-3 sm:grid-cols-2 xl:grid-cols-4" : "grid gap-3 sm:grid-cols-2"}>
                {question.selects?.map((item) => (
                  <label key={item.id} className="block">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-primary">{item.label}</span>
                    <select
                      className="field"
                      value={answer?.selects?.[item.id] ?? ""}
                      onChange={(event) => onChange({ ...answer, selects: { ...answer?.selects, [item.id]: event.target.value } })}
                    >
                      <option value="">Selecione</option>
                      {item.options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                    </select>
                  </label>
                ))}
              </div>
            ) : null}
            {question.id === "relacao_ap" && angleSummary(answer?.selects) ? (
              <p className="text-sm text-muted">Leitura do resumo: <strong className="text-ink">{angleSummary(answer?.selects)}</strong></p>
            ) : null}
            {question.id === "queixa_principal" && answer?.yn === "SIM" ? (
              <ComplaintPicker
                complaints={complaints}
                selected={Array.isArray(answer.details?.queixas) ? answer.details.queixas : []}
                onChange={(queixas) => setDetail("queixas", queixas)}
                onCreate={onCreateComplaint}
              />
            ) : null}
            {question.id !== "queixa_principal" ? details.map((detail) => {
              if (detail.type === "note") return <p key={detail.text} className="text-[13px] text-muted">{detail.text}</p>;
              if (detail.type === "chips") {
                const selected = Array.isArray(answer?.details?.[detail.id]) ? answer!.details![detail.id] as string[] : [];
                return (
                  <div key={detail.id}>
                    {detail.label ? <p className="mb-2 text-sm font-medium">{detail.label}</p> : null}
                    <div className="flex flex-wrap gap-2">
                      {detail.options.map((option) => (
                        <Chip
                          key={option.id}
                          pressed={selected.includes(option.id)}
                          onClick={() => {
                            const next = selected.includes(option.id) ? selected.filter((item) => item !== option.id) : [...selected, option.id];
                            setDetail(detail.id, next);
                          }}
                        >
                          {option.label}
                        </Chip>
                      ))}
                    </div>
                  </div>
                );
              }
              if (detail.type === "select") {
                return (
                  <label key={detail.id} className="block max-w-xs">
                    {detail.label ? <span className="label">{detail.label}</span> : null}
                    <select className="field" value={typeof answer?.details?.[detail.id] === "string" ? String(answer?.details?.[detail.id]) : ""} onChange={(event) => setDetail(detail.id, event.target.value)}>
                      <option value="">Selecione</option>
                      {detail.options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                    </select>
                  </label>
                );
              }
              if (detail.type === "selects") {
                const map = answer?.details?.[detail.id];
                const current = map && typeof map === "object" && !Array.isArray(map) ? map : {};
                return (
                  <div key={detail.id} className="grid gap-3 rounded-xl bg-lilac p-3 sm:grid-cols-2 xl:grid-cols-4">
                    {detail.items.map((item) => (
                      <label key={item.id}>
                        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-primary">{item.label}</span>
                        <select className="field" value={current[item.id] ?? ""} onChange={(event) => setDetail(detail.id, { ...current, [item.id]: event.target.value })}>
                          <option value="">Selecione</option>
                          {item.options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                        </select>
                      </label>
                    ))}
                  </div>
                );
              }
              if (detail.type === "text" || detail.type === "number") {
                return (
                  <label key={detail.id} className="block">
                    {detail.label ? <span className="label">{detail.label}</span> : null}
                    <input
                      className="field"
                      placeholder={detail.placeholder}
                      value={typeof answer?.details?.[detail.id] === "string" ? String(answer?.details?.[detail.id]) : ""}
                      onChange={(event) => setDetail(detail.id, event.target.value)}
                    />
                    {detail.type === "number" && detail.hint ? <span className="mt-1 block text-[13px] text-muted">{detail.hint}</span> : null}
                  </label>
                );
              }
              return null;
            }) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function ComplaintPicker({
  complaints,
  selected,
  onChange,
  onCreate,
}: {
  complaints: ComplaintDTO[];
  selected: string[];
  onChange: (values: string[]) => void;
  onCreate: (label: string) => Promise<string | null>;
}) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const options = useMemo(() => {
    const query = text.trim().toLowerCase();
    return complaints.filter((item) => item.label.toLowerCase().includes(query) && !selected.includes(item.label)).slice(0, 8);
  }, [complaints, selected, text]);

  async function add(label: string) {
    const clean = label.trim();
    if (!clean || selected.includes(clean)) return;
    onChange([...selected, clean]);
    setText("");
    setOpen(false);
  }

  return (
    <div>
      <p className="mb-2 text-sm font-medium">Selecione as queixas principais do paciente</p>
      <div className="relative">
        <input
          className="field"
          placeholder="Buscar ou digitar uma queixa…"
          value={text}
          onFocus={() => setOpen(true)}
          onChange={(event) => { setText(event.target.value); setOpen(true); }}
          onKeyDown={async (event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              const known = complaints.find((item) => item.label.toLowerCase() === text.trim().toLowerCase());
              if (!known && text.trim()) await onCreate(text);
              await add(known?.label ?? text);
            }
          }}
        />
        {open && text.trim() ? (
          <ul className="absolute z-20 mt-1 max-h-48 w-full overflow-auto rounded-xl border border-line bg-white shadow-lg">
            {options.map((item) => (
              <li key={item.id}>
                <button type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-lilac" onClick={() => add(item.label)}>{item.label}</button>
              </li>
            ))}
            {!complaints.some((item) => item.label.toLowerCase() === text.trim().toLowerCase()) ? (
              <li>
                <button type="button" className="block w-full px-3 py-2 text-left text-sm text-primary hover:bg-lilac" onClick={async () => { await onCreate(text); await add(text); }}>
                  Usar “{text.trim()}”
                </button>
              </li>
            ) : null}
          </ul>
        ) : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {selected.map((label) => (
          <button key={label} type="button" className="chip" aria-pressed="true" onClick={() => onChange(selected.filter((item) => item !== label))}>
            {label} ×
          </button>
        ))}
      </div>
    </div>
  );
}
