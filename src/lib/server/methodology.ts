import { factorFromRule, sortFactors, type CephFactorDef } from "../domain/ceph";
import type { ClinicalRule, ProtocolRecord } from "../domain/problems";
import type { VisibilityRule } from "../domain/questions";
import { all, parseJson } from "./db";

export type RuleView = {
  id: string;
  code: string;
  version: number;
  purpose: string;
  inputs: string;
  formulas: string;
  se: string;
  entao: string;
  classifications: string;
  dependencies: string;
  exceptions: string;
  requiredData: string;
  foundation: string;
  definition: unknown;
  status: string;
  updatedAt: string;
};

type RuleRow = {
  id: string;
  code: string;
  version: number;
  purpose: string;
  inputs: string;
  formulas: string;
  se_text: string;
  entao_text: string;
  classifications: string;
  dependencies: string;
  exceptions: string;
  required_data: string;
  foundation: string;
  definition_json: string;
  status: string;
  updated_at: string;
};

export type ProtocolView = {
  id: string;
  code: string;
  version: number;
  title: string;
  objective: string;
  alternatives: string[];
  limits: string;
  contraindications: string;
  linkedFindings: string[];
  hideIfCephMeaningIncludes: { code: string; text: string }[];
  status: string;
  updatedAt: string;
};

type ProtocolRow = {
  id: string;
  code: string;
  version: number;
  title: string;
  objective: string;
  alternatives_json: string;
  limits_text: string;
  contraindications: string;
  linked_findings_json: string;
  applies_when_json: string;
  status: string;
  updated_at: string;
};

function mapRule(row: RuleRow): RuleView {
  return {
    id: row.id,
    code: row.code,
    version: row.version,
    purpose: row.purpose,
    inputs: row.inputs,
    formulas: row.formulas,
    se: row.se_text,
    entao: row.entao_text,
    classifications: row.classifications,
    dependencies: row.dependencies,
    exceptions: row.exceptions,
    requiredData: row.required_data,
    foundation: row.foundation,
    definition: parseJson(row.definition_json, {}),
    status: row.status,
    updatedAt: row.updated_at,
  };
}

function mapProtocol(row: ProtocolRow): ProtocolView {
  const applies = parseJson<{ hideIfCephMeaningIncludes?: { code: string; text: string }[] }>(row.applies_when_json, {});
  return {
    id: row.id,
    code: row.code,
    version: row.version,
    title: row.title,
    objective: row.objective,
    alternatives: parseJson<string[]>(row.alternatives_json, []),
    limits: row.limits_text,
    contraindications: row.contraindications,
    linkedFindings: parseJson<string[]>(row.linked_findings_json, []),
    hideIfCephMeaningIncludes: Array.isArray(applies.hideIfCephMeaningIncludes) ? applies.hideIfCephMeaningIncludes : [],
    status: row.status,
    updatedAt: row.updated_at,
  };
}

export function listRules() {
  return all<RuleRow>(`SELECT * FROM rules ORDER BY code, version DESC`).map(mapRule);
}

export function listProtocols() {
  return all<ProtocolRow>(`SELECT * FROM protocols ORDER BY title, version DESC`).map(mapProtocol);
}

function asVisibility(definition: unknown): VisibilityRule | null {
  if (!definition || typeof definition !== "object") return null;
  const row = definition as { kind?: string; questionId?: string; hideWhen?: VisibilityRule["hideWhen"] };
  if (row.kind !== "visibility" || !row.questionId || !row.hideWhen) return null;
  return { questionId: row.questionId, hideWhen: row.hideWhen };
}

export function approvedGuidance() {
  const latestRule = new Map<string, RuleView>();
  for (const rule of listRules()) {
    if (rule.status !== "aprovado") continue;
    const current = latestRule.get(rule.code);
    if (!current || rule.version > current.version) latestRule.set(rule.code, rule);
  }
  const latestProtocol = new Map<string, ProtocolView>();
  for (const protocol of listProtocols()) {
    if (protocol.status !== "aprovado") continue;
    const current = latestProtocol.get(protocol.code);
    if (!current || protocol.version > current.version) latestProtocol.set(protocol.code, protocol);
  }
  return {
    regras: [...latestRule.values()].map((rule) => ({
      codigo: rule.code,
      versao: rule.version,
      finalidade: rule.purpose,
      formula: rule.formulas,
      se: rule.se,
      entao: rule.entao,
      classificacoes: rule.classifications,
      excecoes: rule.exceptions,
      fundamentacao: rule.foundation,
    })),
    protocolos: [...latestProtocol.values()].map((protocol) => ({
      titulo: protocol.title,
      objetivo: protocol.objective,
      alternativas: protocol.alternatives,
      limites: protocol.limits,
      contraindicacoes: protocol.contraindications,
      achadosLigados: protocol.linkedFindings,
    })),
  };
}

export function approvedBundle() {
  const rules = listRules().filter((rule) => rule.status === "aprovado");
  const protocols = listProtocols().filter((protocol) => protocol.status === "aprovado");
  const factors = new Map<string, { version: number; factor: CephFactorDef }>();
  const clinical: ClinicalRule[] = [];
  const visibility: VisibilityRule[] = [];
  const versions: { id: string; code: string; version: number }[] = [];
  for (const rule of rules) {
    versions.push({ id: rule.id, code: rule.code, version: rule.version });
    const kind = (rule.definition as { kind?: string } | null)?.kind;
    if (kind === "ceph-factor") {
      const factor = factorFromRule(rule.definition);
      if (!factor) continue;
      const current = factors.get(factor.code);
      if (!current || rule.version > current.version) factors.set(factor.code, { version: rule.version, factor });
    } else if (kind === "clinical") {
      clinical.push(rule.definition as ClinicalRule);
    } else {
      const visibilityRule = asVisibility(rule.definition);
      if (visibilityRule) visibility.push(visibilityRule);
    }
  }
  const byCode = new Map<string, ProtocolView>();
  for (const protocol of protocols) {
    const current = byCode.get(protocol.code);
    if (!current || protocol.version > current.version) byCode.set(protocol.code, protocol);
  }
  return {
    factors: sortFactors([...factors.values()].map((item) => item.factor)),
    clinical,
    visibility,
    versions,
    protocols: [...byCode.values()].map<ProtocolRecord>((protocol) => ({
      id: protocol.id,
      title: protocol.title,
      objective: protocol.objective,
      alternatives: protocol.alternatives,
      limits: protocol.limits,
      contraindications: protocol.contraindications,
      linkedFindings: protocol.linkedFindings,
      hideIfCephMeaningIncludes: protocol.hideIfCephMeaningIncludes,
    })),
  };
}
