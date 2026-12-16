import { factorFromRule } from "../domain/ceph";
import { findingCatalog } from "../domain/problems";
import { buildProblems } from "../domain/problems";
import type { AnswerValue } from "../domain/questions";
import { all, get, nowIso, parseJson, run, uid } from "./db";
import { proposeRule } from "./gemini";
import { HttpError } from "./http";
import { approvedBundle, listProtocols, listRules, type ProtocolView } from "./methodology";

const FLOW: Record<string, string[]> = {
  rascunho: ["teste"],
  teste: ["rascunho", "aprovado"],
  aprovado: ["aposentado"],
  aposentado: [],
};

function text(value: unknown, max = 4000) {
  return String(value ?? "").trim().slice(0, max);
}

function codeOf(value: unknown) {
  const code = text(value, 40);
  if (!/^[A-Za-z0-9._-]{2,40}$/.test(code)) throw new HttpError(400, "Use um código curto, sem espaços.");
  return code;
}

function definitionOf(value: unknown, code: string) {
  const definition = value && typeof value === "object" ? value : { kind: "note" };
  if ((definition as { kind?: string }).kind === "ceph-factor") {
    const factor = factorFromRule(definition);
    if (!factor) throw new HttpError(400, "A definição numérica está incompleta. O DP precisa ser maior que zero.");
    if (factor.code !== code) throw new HttpError(400, "O código da definição precisa ser o mesmo da regra.");
  }
  return definition;
}

function insertRule(input: Record<string, unknown>, status = "rascunho") {
  const code = codeOf(input.code);
  const version = (get<{ n: number }>(`SELECT COALESCE(MAX(version), 0) + 1 AS n FROM rules WHERE code = ?`, code)?.n ?? 1);
  const id = uid();
  const stamp = nowIso();
  const definition = definitionOf(input.definition, code);
  run(
    `INSERT INTO rules (
      id, code, version, purpose, inputs, formulas, se_text, entao_text, classifications, dependencies,
      exceptions, required_data, foundation, definition_json, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    code,
    version,
    text(input.purpose, 500),
    text(input.inputs),
    text(input.formulas),
    text(input.se),
    text(input.entao),
    text(input.classifications),
    text(input.dependencies),
    text(input.exceptions),
    text(input.requiredData),
    text(input.foundation),
    JSON.stringify(definition),
    status,
    stamp,
    stamp,
  );
  return listRules().find((rule) => rule.id === id)!;
}

export function createRule(input: Record<string, unknown>) {
  return { rule: insertRule(input), forked: false };
}

export function updateRule(id: string, input: Record<string, unknown>) {
  const current = listRules().find((rule) => rule.id === id);
  if (!current) throw new HttpError(404, "Regra não encontrada.");
  if (current.status === "aposentado") throw new HttpError(400, "Regra aposentada não volta a ser editada. Crie outra versão.");
  const next = {
    code: current.code,
    purpose: input.purpose ?? current.purpose,
    inputs: input.inputs ?? current.inputs,
    formulas: input.formulas ?? current.formulas,
    se: input.se ?? current.se,
    entao: input.entao ?? current.entao,
    classifications: input.classifications ?? current.classifications,
    dependencies: input.dependencies ?? current.dependencies,
    exceptions: input.exceptions ?? current.exceptions,
    requiredData: input.requiredData ?? current.requiredData,
    foundation: input.foundation ?? current.foundation,
    definition: input.definition ?? current.definition,
  };
  if (current.status === "aprovado" && !input.status) {
    return { rule: insertRule(next), forked: true };
  }
  const status = typeof input.status === "string" ? input.status : current.status;
  if (status !== current.status && !FLOW[current.status]?.includes(status)) {
    throw new HttpError(400, "Passe por rascunho, teste e só então aprovado.");
  }
  const definition = definitionOf(next.definition, current.code);
  const stamp = nowIso();
  if (status === "aprovado") {
    run(`UPDATE rules SET status = 'aposentado', updated_at = ? WHERE code = ? AND status = 'aprovado' AND id != ?`, stamp, current.code, id);
  }
  run(
    `UPDATE rules SET purpose = ?, inputs = ?, formulas = ?, se_text = ?, entao_text = ?, classifications = ?, dependencies = ?,
      exceptions = ?, required_data = ?, foundation = ?, definition_json = ?, status = ?, updated_at = ? WHERE id = ?`,
    text(next.purpose, 500),
    text(next.inputs),
    text(next.formulas),
    text(next.se),
    text(next.entao),
    text(next.classifications),
    text(next.dependencies),
    text(next.exceptions),
    text(next.requiredData),
    text(next.foundation),
    JSON.stringify(definition),
    status,
    stamp,
    id,
  );
  return { rule: listRules().find((rule) => rule.id === id)!, forked: false };
}

export async function proposeRuleDraft(clinicalText: string) {
  const clean = clinicalText.trim();
  if (clean.length < 20) throw new HttpError(400, "Cole um texto clínico um pouco mais completo.");
  const proposal = await proposeRule(clean);
  const rule = insertRule({ ...proposal, code: `proposta-${uid().slice(0, 8)}` });
  return { rule, forked: false };
}

function protocolInput(input: Record<string, unknown>, current?: ProtocolView) {
  const alternatives = Array.isArray(input.alternatives)
    ? input.alternatives.map((item) => String(item).trim()).filter(Boolean)
    : text(input.alternativesText ?? current?.alternatives.join("\n"))
        .split("\n")
        .map((item) => item.trim())
        .filter(Boolean);
  const linkedFindings = Array.isArray(input.linkedFindings)
    ? input.linkedFindings.map(String)
    : text(input.linkedText ?? current?.linkedFindings.join("\n"))
        .split(/[\n,]/)
        .map((item) => item.trim())
        .filter(Boolean);
  const hide = Array.isArray(input.hideIfCephMeaningIncludes)
    ? input.hideIfCephMeaningIncludes
    : current?.hideIfCephMeaningIncludes ?? [];
  return {
    code: codeOf(input.code ?? current?.code),
    title: text(input.title ?? current?.title, 160),
    objective: text(input.objective ?? current?.objective),
    alternatives,
    limits: text(input.limits ?? current?.limits),
    contraindications: text(input.contraindications ?? current?.contraindications),
    linkedFindings,
    hide,
  };
}

export function createProtocol(input: Record<string, unknown>) {
  const data = protocolInput(input);
  if (data.title.length < 2) throw new HttpError(400, "Dê um título ao protocolo.");
  const version = get<{ n: number }>(`SELECT COALESCE(MAX(version), 0) + 1 AS n FROM protocols WHERE code = ?`, data.code)?.n ?? 1;
  const id = uid();
  const stamp = nowIso();
  run(
    `INSERT INTO protocols (
      id, code, version, title, objective, alternatives_json, limits_text, contraindications, linked_findings_json, applies_when_json, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'rascunho', ?, ?)`,
    id,
    data.code,
    version,
    data.title,
    data.objective,
    JSON.stringify(data.alternatives),
    data.limits,
    data.contraindications,
    JSON.stringify(data.linkedFindings),
    JSON.stringify({ hideIfCephMeaningIncludes: data.hide }),
    stamp,
    stamp,
  );
  return listProtocols().find((protocol) => protocol.id === id)!;
}

export function updateProtocol(id: string, input: Record<string, unknown>) {
  const current = listProtocols().find((protocol) => protocol.id === id);
  if (!current) throw new HttpError(404, "Protocolo não encontrado.");
  if (current.status === "aposentado") throw new HttpError(400, "Protocolo aposentado não volta a ser editado.");
  const data = protocolInput(input, current);
  if (current.status === "aprovado" && !input.status) {
    return createProtocol({ ...data, alternatives: data.alternatives, linkedFindings: data.linkedFindings, hideIfCephMeaningIncludes: data.hide });
  }
  const status = typeof input.status === "string" ? input.status : current.status;
  if (status !== current.status && !FLOW[current.status]?.includes(status)) {
    throw new HttpError(400, "Passe por rascunho, teste e só então aprovado.");
  }
  const stamp = nowIso();
  if (status === "aprovado") {
    run(`UPDATE protocols SET status = 'aposentado', updated_at = ? WHERE code = ? AND status = 'aprovado' AND id != ?`, stamp, current.code, id);
  }
  run(
    `UPDATE protocols SET title = ?, objective = ?, alternatives_json = ?, limits_text = ?, contraindications = ?, linked_findings_json = ?, applies_when_json = ?, status = ?, updated_at = ? WHERE id = ?`,
    data.title,
    data.objective,
    JSON.stringify(data.alternatives),
    data.limits,
    data.contraindications,
    JSON.stringify(data.linkedFindings),
    JSON.stringify({ hideIfCephMeaningIncludes: data.hide }),
    status,
    stamp,
    id,
  );
  return listProtocols().find((protocol) => protocol.id === id)!;
}

export function saveComplaint(label: string, scope: "institucional" | "pessoal" = "institucional") {
  const clean = label.trim().replace(/\s+/g, " ");
  if (clean.length < 2 || clean.length > 80) throw new HttpError(400, "Escreva a queixa em até 80 caracteres.");
  const existing = get<{ id: string; scope: string }>(`SELECT id, scope FROM complaints WHERE lower(label) = lower(?) AND status = 'aprovado' LIMIT 1`, clean);
  if (existing) {
    if (scope === "institucional" && existing.scope !== "institucional") {
      run(`UPDATE complaints SET scope = 'institucional' WHERE id = ?`, existing.id);
    }
    return existing.id;
  }
  const id = uid();
  run(`INSERT INTO complaints (id, label, scope, status, created_at) VALUES (?, ?, ?, 'aprovado', ?)`, id, clean, scope, nowIso());
  return id;
}

export function retireComplaint(id: string) {
  const row = get<{ id: string }>(`SELECT id FROM complaints WHERE id = ?`, id);
  if (!row) throw new HttpError(404, "Queixa não encontrada.");
  run(`UPDATE complaints SET status = 'aposentado' WHERE id = ?`, id);
}

export function createTest(name: string, input: unknown, expected: unknown) {
  const clean = name.trim();
  if (clean.length < 2) throw new HttpError(400, "Dê um nome ao caso.");
  const id = uid();
  run(
    `INSERT INTO test_cases (id, name, input_json, expected_json, last_result_json, last_match, updated_at) VALUES (?, ?, ?, ?, NULL, NULL, ?)`,
    id,
    clean.slice(0, 120),
    JSON.stringify(input ?? {}),
    JSON.stringify(expected ?? {}),
    nowIso(),
  );
  return id;
}

export function runTest(id: string) {
  const row = get<{ id: string; input_json: string; expected_json: string }>(`SELECT id, input_json, expected_json FROM test_cases WHERE id = ?`, id);
  if (!row) throw new HttpError(404, "Caso não encontrado.");
  const input = parseJson<{ measurements?: Record<string, number | null>; answers?: Record<string, AnswerValue> }>(row.input_json, {});
  const expected = parseJson<{ meanings?: Record<string, string>; problemIds?: string[] }>(row.expected_json, {});
  const bundle = approvedBundle();
  const result = buildProblems({
    answers: input.answers ?? {},
    factors: bundle.factors,
    measured: input.measurements ?? {},
    clinicalRules: bundle.clinical,
    visibilityRules: bundle.visibility,
    protocols: bundle.protocols,
  });
  let match = true;
  for (const [code, meaning] of Object.entries(expected.meanings ?? {})) {
    if (result.meanings[code] !== meaning) match = false;
  }
  if (expected.problemIds) {
    const ids = result.problems.map((problem) => problem.id).sort();
    const wanted = [...expected.problemIds].sort();
    if (JSON.stringify(ids) !== JSON.stringify(wanted)) match = false;
  }
  const payload = {
    meanings: result.meanings,
    problemIds: result.problems.map((problem) => problem.id),
    problems: result.problems.map((problem) => ({ id: problem.id, title: problem.title, detail: problem.detail })),
  };
  run(`UPDATE test_cases SET last_result_json = ?, last_match = ?, updated_at = ? WHERE id = ?`, JSON.stringify(payload), match ? 1 : 0, nowIso(), id);
  return { match, result: payload };
}

export function addReference(ruleId: string, title: string, source: string, note: string) {
  const rule = get<{ id: string }>(`SELECT id FROM rules WHERE id = ?`, ruleId);
  if (!rule) throw new HttpError(404, "Regra não encontrada.");
  if (title.trim().length < 2) throw new HttpError(400, "Informe o título da referência.");
  const id = uid();
  run(
    `INSERT INTO rule_references (id, rule_id, title, source, note, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
    id,
    ruleId,
    title.trim().slice(0, 200),
    source.trim().slice(0, 300),
    note.trim().slice(0, 1000),
    nowIso(),
  );
  return id;
}

export function deleteReference(id: string) {
  run(`DELETE FROM rule_references WHERE id = ?`, id);
}

export function adminState() {
  const rules = listRules();
  return {
    rules,
    protocols: listProtocols(),
    complaints: all<{ id: string; label: string; scope: string; status: string }>(`SELECT id, label, scope, status FROM complaints ORDER BY scope, label`),
    tests: all<{ id: string; name: string; input_json: string; expected_json: string; last_result_json: string | null; last_match: number | null }>(
      `SELECT id, name, input_json, expected_json, last_result_json, last_match FROM test_cases ORDER BY updated_at DESC`,
    ).map((row) => ({
      id: row.id,
      name: row.name,
      input: parseJson(row.input_json, {}),
      expected: parseJson(row.expected_json, {}),
      lastResult: parseJson(row.last_result_json, null),
      match: row.last_match == null ? null : row.last_match === 1,
    })),
    references: all<{ id: string; rule_id: string; title: string; source: string; note: string }>(
      `SELECT id, rule_id, title, source, note FROM rule_references ORDER BY created_at DESC`,
    ),
    divergences: all<{ id: string; factor_key: string; engine_value: string; clinician_value: string; created_at: string; patient_name: string }>(
      `SELECT d.id, d.factor_key, d.engine_value, d.clinician_value, d.created_at, p.name AS patient_name
       FROM divergences d
       JOIN documentations doc ON doc.id = d.documentation_id
       JOIN treatments t ON t.id = doc.treatment_id
       JOIN patients p ON p.id = t.patient_id
       ORDER BY d.created_at DESC LIMIT 80`,
    ),
    findings: findingCatalog(),
  };
}

export type AdminState = ReturnType<typeof adminState>;
