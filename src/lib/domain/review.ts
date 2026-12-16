export type CaseAlternative = {
  id: string;
  titulo: string;
  resumo: string;
  pros: string[];
  contras: string[];
  melhor: boolean;
};

export type CaseReview = {
  notas: Record<string, string>;
  considera: Record<string, boolean>;
  fora: Record<string, boolean>;
  alternativas: CaseAlternative[];
  escolhida: string;
  leitura: string;
  base: string[];
  planoBase: string;
};

function line(value: unknown, max: number) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function flagMap(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, boolean> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (typeof item === "boolean") out[key.slice(0, 80)] = item;
  }
  return out;
}

function textMap(value: unknown, max: number) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, string> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    const text = line(item, max);
    if (text) out[key.slice(0, 80)] = text;
  }
  return out;
}

export function emptyReview(): CaseReview {
  return { notas: {}, considera: {}, fora: {}, alternativas: [], escolhida: "", leitura: "", base: [], planoBase: "" };
}

export function parseReview(raw: unknown): CaseReview {
  const row = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const alternativas = (Array.isArray(row.alternativas) ? row.alternativas : []).slice(0, 4).flatMap((item, index) => {
    const alt = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
    const titulo = line(alt.titulo, 120);
    if (!titulo) return [];
    const pros = (Array.isArray(alt.pros) ? alt.pros : []).map((entry) => line(entry, 240)).filter(Boolean).slice(0, 4);
    const contras = (Array.isArray(alt.contras) ? alt.contras : []).map((entry) => line(entry, 240)).filter(Boolean).slice(0, 4);
    return [{
      id: line(alt.id, 40) || `alt-${index + 1}`,
      titulo,
      resumo: line(alt.resumo, 700),
      pros,
      contras,
      melhor: alt.melhor === true,
    }];
  });
  if (alternativas.length && !alternativas.some((item) => item.melhor)) alternativas[0].melhor = true;
  const escolhida = line(row.escolhida, 40);
  const base = (Array.isArray(row.base) ? row.base : []).map((item) => line(item, 80)).filter(Boolean).slice(0, 80);
  return {
    notas: textMap(row.notas, 700),
    considera: flagMap(row.considera),
    fora: flagMap(row.fora),
    alternativas,
    escolhida: alternativas.some((item) => item.id === escolhida) ? escolhida : alternativas.find((item) => item.melhor)?.id ?? "",
    leitura: line(row.leitura, 900),
    base,
    planoBase: line(row.planoBase, 40),
  };
}

export function parseNoteItems(raw: unknown) {
  const row = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const items = Array.isArray(row.itens) ? row.itens : [];
  return textMap(Object.fromEntries(items.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const id = line((item as { id?: unknown }).id, 80);
    const nota = line((item as { nota?: unknown }).nota, 700);
    return id && nota ? [[id, nota]] : [];
  })), 700);
}

export function keptIds(problems: { id: string }[], review: CaseReview) {
  return problems.filter((problem) => review.considera[problem.id] !== false && review.fora[problem.id] !== true).map((problem) => problem.id);
}
