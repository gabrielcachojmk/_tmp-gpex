"use client";

import { Fragment, useEffect, useState } from "react";
import { CERVICAL_OPTIONS, GROWTH_OPTIONS } from "@/lib/domain/catalog";
import { interpretMeasure, type Severity } from "@/lib/domain/ceph";
import type { CephDTO, CephRowDTO } from "@/lib/domain/dto";
import { formatDecimal, parseDecimal } from "@/lib/domain/format";
import { badgeClass } from "../ui";

export function CephPanel({
  ceph,
  onMeasure,
  onMeta,
  onConclusion,
  onRestore,
  onExtract,
  images,
}: {
  ceph: CephDTO;
  onMeasure: (code: string, measured: number | null) => Promise<void>;
  onMeta: (cervical: string, growth: string) => Promise<void>;
  onConclusion: (key: string, value: string, isProblem: boolean) => Promise<void>;
  onRestore: (key: string) => Promise<void>;
  onExtract: (imageId: string) => Promise<void>;
  images: { id: string; name: string; classification: string }[];
}) {
  const [exam, setExam] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [imageId, setImageId] = useState(images.find((image) => image.classification === "LATERAL_XRAY")?.id ?? images[0]?.id ?? "");

  useEffect(() => {
    const next = images.find((image) => image.classification === "LATERAL_XRAY") ?? images[0];
    setImageId(next?.id ?? "");
  }, [images]);

  let lastSection = "";
  return (
    <div className="space-y-4">
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h2 className="font-semibold">1. Análise Cefalométrica</h2>
          <button type="button" className="btn btn-secondary" onClick={() => { setMessage(""); setExam(true); }}>Enviar exame</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-4 py-3">Fatores</th>
                <th className="px-3 py-3">Medido</th>
                <th className="px-3 py-3">Padrão</th>
                <th className="px-3 py-3">Desvio</th>
                <th className="px-3 py-3">Significado</th>
              </tr>
            </thead>
            <tbody>
              {ceph.rows.map((row) => {
                const header = row.section !== lastSection ? row.sectionLabel : null;
                lastSection = row.section;
                return (
                  <Fragment key={row.code}>
                    {header ? (
                      <tr>
                        <td colSpan={5} className="bg-lilac px-4 py-2 text-xs font-semibold uppercase tracking-wide text-primary">{header}</td>
                      </tr>
                    ) : null}
                    <MeasureRow row={row} factor={ceph.factors.find((item) => item.code === row.code)} onMeasure={onMeasure} />
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="grid gap-4 border-t border-line p-4 md:grid-cols-2">
          <label>
            <span className="label">Estágio de crescimento</span>
            <select className="field" value={ceph.cervicalStage} onChange={(event) => void onMeta(event.target.value, ceph.growthDirection)}>
              <option value="">Selecione</option>
              {CERVICAL_OPTIONS.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label>
            <span className="label">Direção</span>
            <select className="field" value={ceph.growthDirection} onChange={(event) => void onMeta(ceph.cervicalStage, event.target.value)}>
              <option value="">Selecione</option>
              {GROWTH_OPTIONS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
            {ceph.growthSuggestion && ceph.growthDirection !== ceph.growthSuggestion ? (
              <span className="mt-1 block text-[13px] text-muted">Sugestão a partir do FMA: {GROWTH_OPTIONS.find((item) => item.id === ceph.growthSuggestion)?.label}</span>
            ) : null}
          </label>
        </div>
      </section>

      <section className="card p-4">
        <h3 className="font-semibold">Conclusões da Análise — revisão manual pelo ortodontista</h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-muted">
                <th className="py-2">Fatores</th>
                <th className="py-2">Conclusão / interpretação</th>
                <th className="py-2">Problema</th>
              </tr>
            </thead>
            <tbody>
              {ceph.conclusions.map((row) => (
                <tr key={row.key} className="border-t border-line">
                  <td className="py-3 pr-3 font-medium">{row.label}</td>
                  <td className="py-3 pr-3">
                    <select
                      className={`field ${badgeClass(row.level)} h-10`}
                      value={row.value}
                      onChange={(event) => {
                        const meaning = event.target.value;
                        void onConclusion(row.key, meaning, guessProblem(meaning, row.isProblem));
                      }}
                    >
                      <option value="">{row.value ? row.value : "Aguardando medida"}</option>
                      {row.options.map((option) => <option key={option} value={option}>{option}</option>)}
                    </select>
                    {row.manual && row.engineValue && row.engineValue !== row.value ? (
                      <button type="button" className="mt-1 text-xs font-semibold text-primary" onClick={() => void onRestore(row.key)}>
                        Usar sugestão: {row.engineValue}
                      </button>
                    ) : null}
                  </td>
                  <td className="py-3">
                    <label className="inline-flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={row.isProblem} onChange={(event) => void onConclusion(row.key, row.value, event.target.checked)} />
                      Problema
                    </label>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {exam ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button type="button" className="absolute inset-0 bg-[#3E4A63]/45" onClick={() => setExam(false)} aria-label="Fechar" />
          <div className="relative z-10 w-full max-w-md rounded-2xl bg-white p-5">
            <h3 className="text-lg font-semibold">Enviar exame</h3>
            <p className="mt-1 text-sm text-muted">A leitura preenche só os números visíveis na telerradiografia lateral. O restante fica para você conferir.</p>
            <label className="mt-4 block">
              <span className="label">Imagem</span>
              <select className="field" value={imageId} onChange={(event) => setImageId(event.target.value)}>
                {images.map((image) => <option key={image.id} value={image.id}>{image.name}</option>)}
              </select>
            </label>
            {message ? <p className="mt-3 text-sm text-muted">{message}</p> : null}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="btn btn-secondary" onClick={() => setExam(false)}>Cancelar</button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!imageId || pending}
                onClick={async () => {
                  setPending(true);
                  setMessage("");
                  try {
                    await onExtract(imageId);
                    setExam(false);
                  } catch (caught) {
                    setMessage(caught instanceof Error ? caught.message : "Não consegui ler o exame.");
                  } finally {
                    setPending(false);
                  }
                }}
              >
                {pending ? "Lendo as medidas…" : "Ler medidas"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function guessProblem(meaning: string, fallback: boolean) {
  if (!meaning) return false;
  const neutral = ["Equilibrado", "Mesofacial", "Classe I", "Inclinação aceitável", "aceitável"];
  if (neutral.some((item) => meaning.includes(item)) && !meaning.includes("Classe II") && !meaning.includes("Classe III")) return false;
  if (meaning.includes("Classe II") || meaning.includes("Classe III")) return true;
  return fallback || !neutral.some((item) => meaning.includes(item));
}

function MeasureRow({ row, factor, onMeasure }: { row: CephRowDTO; factor: CephDTO["factors"][number] | undefined; onMeasure: (code: string, measured: number | null) => Promise<void> }) {
  const [text, setText] = useState(row.measured == null ? "" : formatDecimal(row.measured));
  const [local, setLocal] = useState(row);
  useEffect(() => {
    setText(row.measured == null ? "" : formatDecimal(row.measured));
    setLocal(row);
  }, [row.measured, row.uncertain, row.meaning, row.deviation, row.level, row.z]);
  const shown = local;
  return (
    <tr className="border-t border-line">
      <td className="px-4 py-2 font-medium">{row.uiName}</td>
      <td className="px-3 py-2">
        <input
          inputMode="decimal"
          aria-label={row.uiName}
          className={`h-8 w-[92px] rounded-full bg-measured px-3 text-center text-sm outline-none ${row.uncertain ? "ring-2 ring-[#E0B15A]" : ""}`}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onBlur={() => {
            const parsed = text.trim() ? parseDecimal(text) : null;
            if (text.trim() && parsed == null) return;
            if (factor && parsed != null) {
              const interpreted = interpretMeasure(factor, parsed);
              if (interpreted) {
                setLocal({ ...row, measured: parsed, uncertain: false, z: interpreted.z, deviation: interpreted.deviation, meaning: interpreted.meaning, level: interpreted.level as Severity });
              }
            }
            void onMeasure(row.code, parsed);
          }}
        />
        {row.uncertain ? <span className="mt-1 block text-[11px] text-[#8A5A12]">conferir</span> : null}
      </td>
      <td className="px-3 py-2 text-muted">{row.normLabel}</td>
      <td className="px-3 py-2 font-semibold" title={shown.z == null ? undefined : `Z ${formatDecimal(shown.z)}`}>{shown.deviation}</td>
      <td className="px-3 py-2">{shown.meaning ? <span className={badgeClass(shown.level)}>{shown.meaning}</span> : <span className="text-muted">–</span>}</td>
    </tr>
  );
}
