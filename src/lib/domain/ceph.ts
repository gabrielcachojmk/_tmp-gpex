export type CephSection = "KEY" | "SOFT" | "ICS" | "COMP";
export type Severity = "neutral" | "mild" | "moderate" | "severe";

export type CephBand = {
  kind: "neutral" | "low" | "high";
  minAbs: number;
  maxAbs: number | null;
  meaning: string;
  problem: boolean;
  priority: number;
};

export type CephFactorDef = {
  kind: "ceph-factor";
  code: string;
  uiName: string;
  section: CephSection;
  norm: number;
  sd: number;
  unit: "°" | "mm";
  signedNorm: boolean;
  bands: CephBand[];
  conclusionKey: string;
};

export type ConclusionRow = {
  key: string;
  label: string;
  from: string;
};

export const CONCLUSION_ROWS: ConclusionRow[] = [
  { key: "vertical", label: "Padrão Esquelético Vertical", from: "FMA" },
  { key: "sagittal", label: "Relação Sagital Esquelética", from: "ANB" },
  { key: "ics_incl", label: "Inclinação ICS", from: "1NA" },
  { key: "ici_incl", label: "Inclinação ICI", from: "IMPA" },
  { key: "lab_sup", label: "Lábio Superior", from: "LABSUP" },
  { key: "lab_inf", label: "Lábio Inferior", from: "LABINF" },
  { key: "pogonion", label: "Pogônio", from: "PG" },
  { key: "soft_profile", label: "Perfil geral de tecidos moles", from: "SOFT" },
  { key: "ics_exp", label: "Exposição Vertical ICS", from: "POEF" },
  { key: "ics_ap", label: "Posição AP ICS", from: "GBLVV" },
  { key: "maxilla_ap", label: "Posição AP da Maxila", from: "NPERPA" },
  { key: "gonial", label: "Ângulo goníaco", from: "GONIACO" },
];

export const SECTION_LABELS: Record<CephSection, string> = {
  KEY: "Key factors",
  SOFT: "Perfil – tecidos moles",
  ICS: "ICS – incisivos superiores",
  COMP: "Complementares",
};

const FACTOR_ORDER = ["FMA", "ANB", "1NA", "IMPA", "LABSUP", "LABINF", "PG", "POEF", "GBLVV", "GONIACO", "NPERPA"];

function bands(neutral: string, low: [string, string, string], high: [string, string, string]): CephBand[] {
  const side = (kind: "low" | "high", labels: [string, string, string]): CephBand[] => [
    { kind, minAbs: 1, maxAbs: 2, meaning: labels[0], problem: true, priority: 50 },
    { kind, minAbs: 2, maxAbs: 3, meaning: labels[1], problem: true, priority: 30 },
    { kind, minAbs: 3, maxAbs: null, meaning: labels[2], problem: true, priority: 10 },
  ];
  return [
    { kind: "neutral", minAbs: 0, maxAbs: 1, meaning: neutral, problem: false, priority: 100 },
    ...side("low", low),
    ...side("high", high),
  ];
}

const mild = (name: string): [string, string, string] => [`${name} leve`, `${name} moderada`, `${name} severa`];
const mildO = (name: string): [string, string, string] => [`${name} leve`, `${name} moderado`, `${name} severo`];

export const CEPH_FACTORS: CephFactorDef[] = [
  {
    kind: "ceph-factor",
    code: "FMA",
    uiName: "FMA",
    section: "KEY",
    norm: 25,
    sd: 3,
    unit: "°",
    signedNorm: false,
    conclusionKey: "vertical",
    bands: bands("Mesofacial", mildO("Padrão horizontal"), mildO("Padrão vertical")),
  },
  {
    kind: "ceph-factor",
    code: "ANB",
    uiName: "ANB",
    section: "KEY",
    norm: 2,
    sd: 1.5,
    unit: "°",
    signedNorm: true,
    conclusionKey: "sagittal",
    bands: bands("Classe I esquelética", mild("Classe III esquelética"), mild("Classe II esquelética")),
  },
  {
    kind: "ceph-factor",
    code: "1NA",
    uiName: "1.NA",
    section: "KEY",
    norm: 22,
    sd: 2,
    unit: "°",
    signedNorm: false,
    conclusionKey: "ics_incl",
    bands: bands("Inclinação aceitável", mild("Lingualização"), mild("Vestibularização")),
  },
  {
    kind: "ceph-factor",
    code: "IMPA",
    uiName: "IMPA",
    section: "KEY",
    norm: 93,
    sd: 3,
    unit: "°",
    signedNorm: false,
    conclusionKey: "ici_incl",
    bands: bands("Inclinação aceitável", mild("Lingualização"), mild("Vestibularização")),
  },
  {
    kind: "ceph-factor",
    code: "LABSUP",
    uiName: "LabSup – SnLVV",
    section: "SOFT",
    norm: 2,
    sd: 2,
    unit: "mm",
    signedNorm: true,
    conclusionKey: "lab_sup",
    bands: bands("Equilibrado – Aceitável", mild("Retrusão"), mild("Protrusão")),
  },
  {
    kind: "ceph-factor",
    code: "LABINF",
    uiName: "LabInf – SnLVV",
    section: "SOFT",
    norm: 0,
    sd: 2,
    unit: "mm",
    signedNorm: true,
    conclusionKey: "lab_inf",
    bands: bands("Equilibrado – Aceitável", mild("Retrusão"), mild("Protrusão")),
  },
  {
    kind: "ceph-factor",
    code: "PG",
    uiName: "Pg' – SnLVV",
    section: "SOFT",
    norm: -5,
    sd: 3,
    unit: "mm",
    signedNorm: true,
    conclusionKey: "pogonion",
    bands: bands("Equilibrado – Aceitável", mild("Retrusão"), mild("Protrusão")),
  },
  {
    kind: "ceph-factor",
    code: "POEF",
    uiName: "1/ – POEF",
    section: "ICS",
    norm: 3,
    sd: 1,
    unit: "mm",
    signedNorm: false,
    conclusionKey: "ics_exp",
    bands: bands(
      "Equilibrado – Aceitável",
      ["Exposição reduzida leve", "Exposição reduzida moderada", "Exposição reduzida severa"],
      ["Exposição aumentada leve", "Exposição aumentada moderada", "Exposição aumentada severa"],
    ),
  },
  {
    kind: "ceph-factor",
    code: "GBLVV",
    uiName: "1/ – GbLVV",
    section: "ICS",
    norm: 2,
    sd: 2,
    unit: "mm",
    signedNorm: true,
    conclusionKey: "ics_ap",
    bands: bands(
      "Equilibrado – Aceitável",
      ["Posição posterior leve", "Posição posterior moderada", "Posição posterior severa"],
      ["Posição anterior leve", "Posição anterior moderada", "Posição anterior severa"],
    ),
  },
  {
    kind: "ceph-factor",
    code: "GONIACO",
    uiName: "Ângulo Goníaco",
    section: "COMP",
    norm: 125,
    sd: 5,
    unit: "°",
    signedNorm: false,
    conclusionKey: "gonial",
    bands: bands(
      "Equilibrado – Aceitável",
      ["Fechado leve", "Fechado moderado", "Fechado severo"],
      ["Aberto leve", "Aberto moderado", "Aberto severo"],
    ),
  },
  {
    kind: "ceph-factor",
    code: "NPERPA",
    uiName: "Nperp – A",
    section: "COMP",
    norm: 0,
    sd: 2,
    unit: "mm",
    signedNorm: true,
    conclusionKey: "maxilla_ap",
    bands: bands("Equilibrado – Aceitável", mild("Retrusão maxilar"), mild("Protrusão maxilar")),
  },
];

export function sortFactors<T extends { code: string; section?: CephSection }>(factors: T[]) {
  return [...factors].sort((a, b) => {
    const ia = FACTOR_ORDER.indexOf(a.code);
    const ib = FACTOR_ORDER.indexOf(b.code);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });
}

export function formatNorm(factor: Pick<CephFactorDef, "norm" | "unit" | "signedNorm">) {
  const abs = String(Math.abs(factor.norm)).replace(".", ",");
  const signed = factor.norm < 0 ? `−${abs}` : factor.signedNorm && factor.norm > 0 ? `+${abs}` : abs;
  return `${signed}${factor.unit}`;
}

export function zScore(measured: number, norm: number, sd: number) {
  return (measured - norm) / sd;
}

export function round2(value: number) {
  return Math.round(value * 100) / 100;
}

export function severityOf(z: number): Severity {
  const abs = Math.abs(z);
  if (abs < 1) return "neutral";
  if (abs < 2) return "mild";
  if (abs < 3) return "moderate";
  return "severe";
}

export function deviationSymbol(z: number) {
  const abs = Math.abs(z);
  if (abs < 1) return "–";
  const marks = abs < 2 ? 1 : abs < 3 ? 2 : 3;
  return (z < 0 ? "−" : "+").repeat(marks);
}

export function matchBand(z: number, bandsIn: CephBand[]) {
  const abs = Math.abs(z);
  if (abs < 1) return bandsIn.find((band) => band.kind === "neutral") ?? null;
  const kind = z >= 0 ? "high" : "low";
  return (
    bandsIn.find((band) => band.kind === kind && abs >= band.minAbs && abs < (band.maxAbs ?? Infinity)) ?? null
  );
}

export type InterpretedMeasure = {
  code: string;
  z: number;
  deviation: string;
  meaning: string;
  level: Severity;
  problem: boolean;
  priority: number;
  conclusionKey: string;
};

export function interpretMeasure(factor: CephFactorDef, measured: number): InterpretedMeasure | null {
  if (!Number.isFinite(measured) || !Number.isFinite(factor.sd) || factor.sd <= 0) return null;
  const z = round2(zScore(measured, factor.norm, factor.sd));
  const band = matchBand(z, factor.bands);
  if (!band) return null;
  return {
    code: factor.code,
    z,
    deviation: deviationSymbol(z),
    meaning: band.meaning,
    level: severityOf(z),
    problem: band.problem,
    priority: band.priority,
    conclusionKey: factor.conclusionKey,
  };
}

export function suggestGrowth(fmaZ: number | null) {
  if (fmaZ == null || !Number.isFinite(fmaZ)) return null;
  if (fmaZ <= -1) return "horizontal";
  if (fmaZ >= 3) return "muito_desfavoravel";
  if (fmaZ >= 1) return "vertical";
  return "equilibrado";
}

export type EngineConclusion = {
  key: string;
  label: string;
  value: string;
  problem: boolean;
  priority: number;
  level: Severity;
  options: string[];
  factorCode: string | null;
};

export function engineConclusions(
  factors: CephFactorDef[],
  measured: Record<string, number | null | undefined>,
): { byKey: Record<string, EngineConclusion>; byCode: Record<string, InterpretedMeasure> } {
  const byCode: Record<string, InterpretedMeasure> = {};
  for (const factor of factors) {
    const value = measured[factor.code];
    if (value == null || !Number.isFinite(value)) continue;
    const interpreted = interpretMeasure(factor, value);
    if (interpreted) byCode[factor.code] = interpreted;
  }

  const byKey: Record<string, EngineConclusion> = {};
  for (const row of CONCLUSION_ROWS) {
    if (row.from === "SOFT") {
      const parts = ["LABSUP", "LABINF", "PG"]
        .map((code) => byCode[code])
        .filter((item): item is InterpretedMeasure => Boolean(item));
      if (!parts.length) continue;
      const problems = parts.filter((item) => item.problem);
      const value = problems.length ? problems.map((item) => item.meaning).join("; ") : "Equilibrado – Aceitável";
      const options = [
        "Equilibrado – Aceitável",
        ...new Set(factors.filter((factor) => ["LABSUP", "LABINF", "PG"].includes(factor.code)).flatMap((factor) => factor.bands.map((band) => band.meaning))),
      ];
      if (!options.includes(value)) options.unshift(value);
      byKey[row.key] = {
        key: row.key,
        label: row.label,
        value,
        problem: problems.length > 0,
        priority: problems.length ? Math.min(...problems.map((item) => item.priority)) : 100,
        level: problems.length ? problems.sort((a, b) => a.priority - b.priority)[0].level : "neutral",
        options,
        factorCode: null,
      };
      continue;
    }
    const factor = factors.find((item) => item.code === row.from);
    const interpreted = byCode[row.from];
    if (!factor || !interpreted) continue;
    const options = factor.bands.map((band) => band.meaning);
    byKey[row.key] = {
      key: row.key,
      label: row.label,
      value: interpreted.meaning,
      problem: interpreted.problem,
      priority: interpreted.priority,
      level: interpreted.level,
      options,
      factorCode: factor.code,
    };
  }
  return { byKey, byCode };
}

export function isCephFactor(value: unknown): value is CephFactorDef {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<CephFactorDef>;
  return row.kind === "ceph-factor" && typeof row.code === "string" && typeof row.norm === "number" && typeof row.sd === "number" && row.sd > 0 && Array.isArray(row.bands);
}

export function factorFromRule(definition: unknown): CephFactorDef | null {
  if (!isCephFactor(definition)) return null;
  return definition;
}
