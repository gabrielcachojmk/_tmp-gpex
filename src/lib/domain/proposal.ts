export const PROPOSAL_ORIGINS = ["protocolo", "metodologia", "complemento"] as const;
export const PROPOSAL_FALLBACK = "Proposta a partir dos achados deste diagnóstico.";

export type ProposalOrigin = (typeof PROPOSAL_ORIGINS)[number];

export type ProposalItem = {
  achado: string;
  analise: string;
  sugestao: string;
  porque: string;
  origem: ProposalOrigin;
  limite: string;
};

export type TreatmentPhase = {
  fase: string;
  tempo: string;
  fazer: string;
  cuidados: string;
  porque: string;
  base: "metodologia" | "conhecimento";
};

export type SourceMark = { kind: "gpex" | "modelo"; label: string };

export type ProposalDoc = {
  leitura: string;
  itens: ProposalItem[];
  emAberto: string[];
  fases: TreatmentPhase[];
  resumo: string;
  pergunta: string;
  fala: string;
  concorda: boolean;
};

function line(value: unknown, max: number) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function originOf(value: unknown): ProposalOrigin {
  return PROPOSAL_ORIGINS.includes(value as ProposalOrigin) ? (value as ProposalOrigin) : "complemento";
}

export function originLabel(origem: ProposalOrigin) {
  return sourceMark(origem).label;
}

export function sourceMark(origem: ProposalOrigin): SourceMark {
  if (origem === "protocolo") return { kind: "gpex", label: "Base de vocês · protocolo" };
  if (origem === "metodologia") return { kind: "gpex", label: "Base de vocês · regra" };
  return { kind: "modelo", label: "Base do modelo" };
}

export function phaseMark(base: TreatmentPhase["base"]): SourceMark {
  if (base === "metodologia") return { kind: "gpex", label: "Base de vocês" };
  return { kind: "modelo", label: "Base do modelo" };
}

export function sourceCounts(doc: ProposalDoc) {
  const marks = [
    ...doc.itens.map((item) => sourceMark(item.origem).kind),
    ...doc.fases.map((phase) => phaseMark(phase.base).kind),
  ];
  return {
    gpex: marks.filter((kind) => kind === "gpex").length,
    modelo: marks.filter((kind) => kind === "modelo").length,
  };
}

export function parseProposal(raw: string): ProposalDoc | null {
  const cleaned = raw.trim().replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```$/, "").trim();
  let data: unknown;
  try {
    data = JSON.parse(cleaned);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") return null;
  const row = data as Record<string, unknown>;
  const leitura = line(row.leitura, 1400);
  const source = Array.isArray(row.itens) ? row.itens : Array.isArray(row.passos) ? row.passos : [];
  const itens = source
    .slice(0, 12)
    .map((item) => itemFrom(item))
    .filter((item) => item.achado && (item.analise || item.sugestao));
  const emAberto = (Array.isArray(row.emAberto) ? row.emAberto : []).map((item) => line(item, 180)).filter(Boolean).slice(0, 6);
  const fases = (Array.isArray(row.fases) ? row.fases : [])
    .slice(0, 6)
    .map((item) => phaseFrom(item))
    .filter((item): item is TreatmentPhase => Boolean(item));
  if (!itens.length && !fases.length) return null;
  return {
    leitura: leitura || PROPOSAL_FALLBACK,
    itens,
    emAberto,
    fases,
    resumo: line(row.resumo, 900),
    pergunta: line(row.pergunta, 220),
    fala: line(row.fala, 900),
    concorda: row.concorda === true,
  };
}

function phaseFrom(item: unknown): TreatmentPhase | null {
  const row = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
  const fase = line(row.fase, 80);
  const fazer = line(row.fazer, 900);
  if (!fase || !fazer) return null;
  return {
    fase,
    tempo: line(row.tempo, 80),
    fazer,
    cuidados: line(row.cuidados, 500),
    porque: line(row.porque, 450),
    base: row.base === "metodologia" ? "metodologia" : "conhecimento",
  };
}

function itemFrom(item: unknown): ProposalItem {
  const step = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
  const liga = (Array.isArray(step.liga) ? step.liga : []).map((entry) => line(entry, 80)).filter(Boolean);
  const achado = line(step.achado, 180) || liga.join(" · ") || line(step.titulo, 90);
  const analise = line(step.analise, 500) || (liga.length ? line(step.titulo, 180) : "");
  const sugestao = line(step.sugestao, 700) || line(step.texto, 700);
  return { achado, analise, sugestao, porque: line(step.porque, 450), origem: originOf(step.origem), limite: line(step.limite, 220) };
}

export function proposalText(doc: ProposalDoc) {
  const steps = doc.itens
    .map((item, index) => {
      const limite = item.limite ? ` Limite: ${item.limite}` : "";
      const porque = item.porque ? ` Por que neste caso: ${item.porque}` : "";
      return `${index + 1}. ${item.achado} (${originLabel(item.origem)}). Análise: ${item.analise} Sugestão: ${item.sugestao}${porque}${limite}`;
    })
    .join("\n\n");
  const aberto = doc.emAberto.length ? `\n\nAinda sem protocolo:\n${doc.emAberto.map((item) => `- ${item}`).join("\n")}` : "";
  const fases = doc.fases.length
    ? `\n\nPlano:\n${doc.fases.map((phase, index) => `${index + 1}. ${phase.fase} (${phase.tempo}, ${phaseMark(phase.base).label}). ${phase.fazer} Cuidados: ${phase.cuidados}${phase.porque ? ` Por que neste caso: ${phase.porque}` : ""}`).join("\n\n")}`
    : "";
  const resumo = doc.resumo ? `\n\nAbordagem: ${doc.resumo}` : "";
  const pergunta = doc.pergunta ? `\n\n${doc.pergunta}` : "";
  return `${doc.leitura}\n\n${steps}${aberto}${fases}${resumo}${pergunta}`.slice(0, 16000);
}
