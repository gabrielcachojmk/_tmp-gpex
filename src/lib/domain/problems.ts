import { isQuestionVisible, problemFromQuestion, type AnswerContext } from "./answers";
import { stageTitle, STAGES } from "./catalog";
import { CEPH_FACTORS, CONCLUSION_ROWS, engineConclusions, type CephFactorDef, type Severity } from "./ceph";
import { QUESTIONS, type AnswerValue, type VisibilityRule, type Yn } from "./questions";
import { meaningIncludes } from "./text";

export type StoredConclusion = {
  key: string;
  value: string;
  isProblem: boolean;
  manual: boolean;
};

export type ClinicalRule = {
  when?: {
    questionId?: string;
    yn?: Yn;
    choice?: string;
    detailIncludes?: string;
  };
  findingId?: string;
  label?: string;
  priority?: number;
};

export type ProtocolRecord = {
  id: string;
  title: string;
  objective: string;
  alternatives: string[];
  limits: string;
  contraindications: string;
  linkedFindings: string[];
  hideIfCephMeaningIncludes: { code: string; text: string }[];
};

export type PlanProtocol = {
  id: string;
  title: string;
  objective: string;
  alternatives: string[];
  limits: string;
  contraindications: string;
};

export type PlanProblem = {
  id: string;
  stage: number;
  stageTitle: string;
  title: string;
  detail: string;
  priority: number;
  level?: Severity;
  codes: string[];
  protocols: PlanProtocol[];
};

function detailBlob(answer: AnswerValue | undefined) {
  const values: string[] = [];
  for (const value of Object.values(answer?.details ?? {})) {
    if (typeof value === "string") values.push(value);
    else if (Array.isArray(value)) values.push(...value);
    else values.push(...Object.values(value));
  }
  return values;
}

function clinicalMatch(rule: ClinicalRule, answers: Record<string, AnswerValue | undefined>) {
  const when = rule.when;
  if (!when?.questionId) return false;
  const answer = answers[when.questionId];
  if (!answer) return false;
  if (when.yn && answer.yn !== when.yn) return false;
  if (when.choice && answer.choice !== when.choice) return false;
  if (when.detailIncludes && !detailBlob(answer).includes(when.detailIncludes)) return false;
  return true;
}

function protocolAllowed(protocol: ProtocolRecord, meanings: Record<string, string>) {
  return protocol.hideIfCephMeaningIncludes.every((rule) => !meaningIncludes(meanings[rule.code] ?? "", rule.text));
}

function attachProtocols(problem: PlanProblem, protocols: ProtocolRecord[], meanings: Record<string, string>) {
  const codes = new Set([problem.id, ...problem.codes]);
  problem.protocols = protocols
    .filter((protocol) => protocolAllowed(protocol, meanings))
    .filter((protocol) => protocol.linkedFindings.some((link) => codes.has(link)))
    .map((protocol) => ({
      id: protocol.id,
      title: protocol.title,
      objective: protocol.objective,
      alternatives: protocol.alternatives,
      limits: protocol.limits,
      contraindications: protocol.contraindications,
    }));
}

export function buildProblems(input: {
  answers: Record<string, AnswerValue | undefined>;
  factors: CephFactorDef[];
  measured: Record<string, number | null | undefined>;
  storedConclusions?: StoredConclusion[];
  clinicalRules?: ClinicalRule[];
  visibilityRules?: VisibilityRule[];
  protocols?: ProtocolRecord[];
  order?: string[];
}) {
  const engine = engineConclusions(input.factors, input.measured);
  const stored = new Map((input.storedConclusions ?? []).map((row) => [row.key, row]));
  const meanings: Record<string, string> = {};
  for (const factor of input.factors) {
    const engineRow = engine.byKey[factor.conclusionKey];
    const saved = stored.get(factor.conclusionKey);
    const meaning = saved?.manual && saved.value ? saved.value : engineRow?.value;
    if (meaning) meanings[factor.code] = meaning;
  }

  const ctx: AnswerContext = {
    answers: input.answers,
    cephMeanings: meanings,
    visibilityRules: input.visibilityRules ?? [],
  };

  const problems: PlanProblem[] = [];

  for (const [key, engineRow] of Object.entries(engine.byKey)) {
    const saved = stored.get(key);
    const manual = Boolean(saved?.manual);
    const value = manual ? saved?.value ?? "" : engineRow.value;
    const isProblem = manual ? Boolean(saved?.isProblem) : engineRow.problem;
    if (!isProblem || !value) continue;
    const factorCode = engineRow.factorCode;
    problems.push({
      id: `ceph:${key}`,
      stage: 1,
      stageTitle: stageTitle(1),
      title: engineRow.label,
      detail: value,
      priority: engineRow.priority,
      level: manual ? undefined : engineRow.level,
      codes: [`ceph:${key}`, factorCode ? `ceph:${factorCode}` : ""].filter(Boolean),
      protocols: [],
    });
  }

  for (const question of QUESTIONS) {
    if (!isQuestionVisible(question, ctx)) continue;
    const problem = problemFromQuestion(question, input.answers[question.id]);
    if (!problem) continue;
    problems.push({
      ...problem,
      stageTitle: stageTitle(problem.stage),
      protocols: [],
    });
  }

  for (const rule of input.clinicalRules ?? []) {
    if (!clinicalMatch(rule, input.answers) || !rule.findingId) continue;
    const existing = problems.find((problem) => problem.id === rule.findingId || problem.codes.includes(rule.findingId!));
    if (existing) {
      if (typeof rule.priority === "number") existing.priority = Math.min(existing.priority, rule.priority);
      continue;
    }
    if (!rule.label) continue;
    problems.push({
      id: rule.findingId,
      stage: 1,
      stageTitle: stageTitle(1),
      title: rule.label,
      detail: "",
      priority: rule.priority ?? 40,
      codes: [rule.findingId],
      protocols: [],
    });
  }

  const protocols = input.protocols ?? [];
  for (const problem of problems) attachProtocols(problem, protocols, meanings);

  const order = input.order ?? [];
  problems.sort((a, b) => {
    if (a.stage !== b.stage) return a.stage - b.stage;
    const ia = order.indexOf(a.id);
    const ib = order.indexOf(b.id);
    if (ia !== -1 || ib !== -1) {
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    }
    return a.priority - b.priority;
  });

  return { problems, meanings, engine };
}

export function missingDiagnosis(
  progress: Record<number, string | undefined>,
  factors: CephFactorDef[],
  measured: Record<string, number | null | undefined>,
) {
  const missing: string[] = STAGES.filter((stage) => progress[stage.id] !== "complete").map((stage) => stage.title);
  const stageOneDone = progress[1] === "complete";
  if (stageOneDone && factors.some((factor) => factor.code === "FMA") && measured.FMA == null) missing.push("Medida FMA");
  if (stageOneDone && factors.some((factor) => factor.code === "ANB") && measured.ANB == null) missing.push("Medida ANB");
  return missing;
}

export function findingCatalog() {
  const items: { id: string; label: string }[] = [];
  for (const factor of CEPH_FACTORS) {
    const row = CONCLUSION_ROWS.find((item) => item.key === factor.conclusionKey);
    items.push({ id: `ceph:${factor.code}`, label: factor.uiName });
    if (row) items.push({ id: `ceph:${row.key}`, label: row.label });
  }
  for (const question of QUESTIONS) {
    items.push({ id: `q:${question.id}`, label: question.prompt });
    for (const option of question.options ?? []) items.push({ id: `q:${question.id}:${option.id}`, label: `${question.prompt} · ${option.label}` });
    for (const select of question.selects ?? []) {
      for (const option of select.options) items.push({ id: `q:${question.id}:${option.id}`, label: `${select.label} · ${option.label}` });
    }
    for (const detail of question.details ?? []) {
      if (detail.type !== "chips" && detail.type !== "select") continue;
      for (const option of detail.options) items.push({ id: `q:${question.id}:${option.id}`, label: `${question.prompt} · ${option.label}` });
    }
  }
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

export function moveProblem(problems: PlanProblem[], id: string, direction: -1 | 1) {
  const current = problems.find((problem) => problem.id === id);
  if (!current) return problems.map((problem) => problem.id);
  const same = problems.filter((problem) => problem.stage === current.stage);
  const index = same.findIndex((problem) => problem.id === id);
  const next = index + direction;
  if (next < 0 || next >= same.length) return problems.map((problem) => problem.id);
  const reordered = [...same];
  const [item] = reordered.splice(index, 1);
  reordered.splice(next, 0, item);
  const replacement = new Map(reordered.map((problem, position) => [problem.id, position]));
  return problems
    .map((problem) => problem)
    .sort((a, b) => {
      if (a.stage !== b.stage) return a.stage - b.stage;
      return (replacement.get(a.id) ?? 0) - (replacement.get(b.id) ?? 0);
    })
    .map((problem) => problem.id);
}
