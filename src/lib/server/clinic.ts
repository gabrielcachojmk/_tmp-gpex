import { answerReading, isQuestionVisible, stageErrorMessages, type AnswerContext } from "../domain/answers";
import { GROWTH_OPTIONS, imageClassLabel, phaseLabel, STAGES, stageTitle } from "../domain/catalog";
import {
  CONCLUSION_ROWS,
  engineConclusions,
  formatNorm,
  interpretMeasure,
  SECTION_LABELS,
  suggestGrowth,
  type CephFactorDef,
} from "../domain/ceph";
import type { CephDTO, ComplaintDTO, ConclusionDTO, DocumentationDTO, ImageDTO, PatientDTO, PlanDTO, PlanMessage, TreatmentDTO, WorkspaceDTO } from "../domain/dto";
import { ageLabel, dateFromISO, formatBR, formatLocal, phoneDigits, planLabel, sexLabel, toISODate } from "../domain/format";
import { parseProposal, proposalText } from "../domain/proposal";
import { buildProblems, missingDiagnosis, type PlanProblem, type StoredConclusion } from "../domain/problems";
import { profileReading } from "../domain/profile";
import { keptIds, parseNoteItems, parseReview, type CaseReview } from "../domain/review";
import { QUESTIONS, questionById, type AnswerValue } from "../domain/questions";
import { all, get, nowIso, parseJson, run, transaction, uid } from "./db";
import { readFile, removeFile, saveUpload } from "./files";
import { draftCaseOptions, draftPlanText, draftProblemNotes, extractMeasures } from "./gemini";
import { HttpError } from "./http";
import { approvedBundle, approvedGuidance } from "./methodology";

type PatientRow = {
  id: string;
  name: string;
  birth_date: string;
  sex: "M" | "F";
  phone: string;
  photo_path: string | null;
  created_at: string;
  updated_at: string;
};

type DocRow = {
  id: string;
  treatment_id: string;
  doc_date: string;
  phase: string;
  created_at: string;
  patient_id: string;
};

function toPatient(row: PatientRow): PatientDTO {
  return {
    id: row.id,
    name: row.name,
    birthDate: row.birth_date,
    birthLabel: formatBR(row.birth_date),
    sex: row.sex,
    phone: row.phone,
    ageLabel: ageLabel(row.birth_date),
    photoUrl: row.photo_path ? `/api/patients/${row.id}/photo?v=${encodeURIComponent(row.updated_at)}` : null,
  };
}

export function assertPatient(body: unknown) {
  if (!body || typeof body !== "object") throw new HttpError(400, "Dados inválidos.");
  const row = body as Record<string, unknown>;
  const name = String(row.name ?? "").trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 120) throw new HttpError(400, "Informe o nome completo.");
  const birthDate = toISODate(String(row.birthDate ?? row.birth ?? ""));
  if (!birthDate) throw new HttpError(400, "Informe uma data de nascimento válida.");
  const sex = row.sex === "M" || row.sex === "F" ? row.sex : null;
  if (!sex) throw new HttpError(400, "Selecione o sexo.");
  const phone = phoneDigits(String(row.phone ?? ""));
  if (phone && (phone.length < 10 || phone.length > 11)) throw new HttpError(400, "Telefone incompleto.");
  return { name, birthDate, sex, phone };
}

export function listPatients() {
  return all<PatientRow>(`SELECT * FROM patients ORDER BY name COLLATE NOCASE`).map(toPatient);
}

export function requirePatient(id: string) {
  const row = get<PatientRow>(`SELECT * FROM patients WHERE id = ?`, id);
  if (!row) throw new HttpError(404, "Paciente não encontrado.");
  return row;
}

export function createPatient(input: ReturnType<typeof assertPatient>) {
  const id = uid();
  const stamp = nowIso();
  run(
    `INSERT INTO patients (id, name, birth_date, sex, phone, photo_path, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`,
    id,
    input.name,
    input.birthDate,
    input.sex,
    input.phone,
    stamp,
    stamp,
  );
  return toPatient(requirePatient(id));
}

export function updatePatient(id: string, input: ReturnType<typeof assertPatient>) {
  requirePatient(id);
  run(
    `UPDATE patients SET name = ?, birth_date = ?, sex = ?, phone = ?, updated_at = ? WHERE id = ?`,
    input.name,
    input.birthDate,
    input.sex,
    input.phone,
    nowIso(),
    id,
  );
  return toPatient(requirePatient(id));
}

export async function setPatientPhoto(id: string, file: File) {
  const patient = requirePatient(id);
  const saved = await saveUpload(file, "photos");
  run(`UPDATE patients SET photo_path = ?, updated_at = ? WHERE id = ?`, saved.storagePath, nowIso(), id);
  removeFile(patient.photo_path);
  return toPatient(requirePatient(id));
}

export function patientPhoto(id: string) {
  const patient = requirePatient(id);
  if (!patient.photo_path) return null;
  const bytes = readFile(patient.photo_path);
  if (!bytes) return null;
  const mime = patient.photo_path.endsWith(".png") ? "image/png" : patient.photo_path.endsWith(".webp") ? "image/webp" : patient.photo_path.endsWith(".gif") ? "image/gif" : "image/jpeg";
  return { bytes, mime };
}

export function deletePatient(id: string) {
  const patient = requirePatient(id);
  const images = all<{ storage_path: string }>(
    `SELECT i.storage_path AS storage_path FROM images i
     JOIN documentations d ON d.id = i.documentation_id
     JOIN treatments t ON t.id = d.treatment_id
     WHERE t.patient_id = ?`,
    id,
  );
  run(`DELETE FROM patients WHERE id = ?`, id);
  for (const image of images) removeFile(image.storage_path);
  removeFile(patient.photo_path);
}

function docDTO(row: { id: string; doc_date: string; phase: string }, birth: string): DocumentationDTO {
  const phase = phaseLabel(row.phase);
  const dateLabel = formatBR(row.doc_date);
  return {
    id: row.id,
    dateISO: row.doc_date,
    dateLabel,
    phase: row.phase,
    phaseLabel: phase,
    ageLabel: ageLabel(birth, new Date(`${row.doc_date}T12:00:00`)),
    selectorLabel: `${dateLabel} – ${phase}`,
  };
}

export function patientChart(id: string) {
  const patient = requirePatient(id);
  const treatments = all<{ id: string; number: number; created_at: string }>(
    `SELECT id, number, created_at FROM treatments WHERE patient_id = ? ORDER BY number DESC`,
    id,
  );
  const cards: TreatmentDTO[] = treatments.map((treatment) => {
    const doc = get<{ id: string; doc_date: string; phase: string }>(
      `SELECT id, doc_date, phase FROM documentations WHERE treatment_id = ? ORDER BY doc_date DESC, created_at DESC LIMIT 1`,
      treatment.id,
    );
    return {
      id: treatment.id,
      number: treatment.number,
      label: planLabel(treatment.number),
      createdLabel: formatLocal(treatment.created_at),
      documentation: doc ? docDTO(doc, patient.birth_date) : null,
    };
  });
  return { patient: toPatient(patient), treatments: cards };
}

function assertPhase(phase: string) {
  if (!["PRE", "DURING", "POST", "RETENTION"].includes(phase)) throw new HttpError(400, "Escolha a fase.");
  return phase;
}

function assertDocDate(value: string) {
  const date = toISODate(value);
  if (!date) throw new HttpError(400, "Informe a data da documentação.");
  return date;
}

async function persistFiles(files: File[]) {
  if (!files.length) throw new HttpError(400, "Envie ao menos uma imagem.");
  if (files.length > 24) throw new HttpError(400, "Envie até 24 imagens por vez.");
  const saved: { storagePath: string; mime: string; name: string }[] = [];
  try {
    for (const file of files) saved.push(await saveUpload(file, "uploads"));
    return saved;
  } catch (error) {
    for (const file of saved) removeFile(file.storagePath);
    throw error;
  }
}

function insertImages(documentationId: string, files: { storagePath: string; mime: string; name: string }[], classification = "UNCLASSIFIED") {
  const stamp = nowIso();
  for (const file of files) {
    run(
      `INSERT INTO images (id, documentation_id, storage_path, original_name, mime, classification, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      uid(),
      documentationId,
      file.storagePath,
      file.name,
      file.mime,
      classification,
      stamp,
    );
  }
}

export async function createTreatment(patientId: string, docDate: string, phase: string, files: File[]) {
  requirePatient(patientId);
  const date = assertDocDate(docDate);
  const safePhase = assertPhase(phase);
  const saved = await persistFiles(files);
  try {
    return transaction(() => {
      const number = get<{ n: number }>(`SELECT COALESCE(MAX(number), 0) + 1 AS n FROM treatments WHERE patient_id = ?`, patientId)?.n ?? 1;
      const treatmentId = uid();
      const documentationId = uid();
      const stamp = nowIso();
      run(
        `INSERT INTO treatments (id, patient_id, number, status, created_at) VALUES (?, ?, ?, 'ACTIVE', ?)`,
        treatmentId,
        patientId,
        number,
        stamp,
      );
      run(
        `INSERT INTO documentations (id, treatment_id, doc_date, phase, created_at) VALUES (?, ?, ?, ?, ?)`,
        documentationId,
        treatmentId,
        date,
        safePhase,
        stamp,
      );
      insertImages(documentationId, saved);
      run(
        `INSERT INTO plans (documentation_id, draft_text, confirmed_text, problem_order_json, updated_at) VALUES (?, '', '', '[]', ?)`,
        documentationId,
        stamp,
      );
      return { treatmentId, documentationId };
    });
  } catch (error) {
    for (const file of saved) removeFile(file.storagePath);
    throw error;
  }
}

export function deleteTreatment(id: string) {
  const treatment = get<{ id: string }>(`SELECT id FROM treatments WHERE id = ?`, id);
  if (!treatment) throw new HttpError(404, "Planejamento não encontrado.");
  const images = all<{ storage_path: string }>(
    `SELECT i.storage_path AS storage_path FROM images i JOIN documentations d ON d.id = i.documentation_id WHERE d.treatment_id = ?`,
    id,
  );
  run(`DELETE FROM treatments WHERE id = ?`, id);
  for (const image of images) removeFile(image.storage_path);
}

export async function addDocumentation(treatmentId: string, docDate: string, phase: string, files: File[]) {
  const treatment = get<{ id: string }>(`SELECT id FROM treatments WHERE id = ?`, treatmentId);
  if (!treatment) throw new HttpError(404, "Planejamento não encontrado.");
  const date = assertDocDate(docDate);
  const safePhase = assertPhase(phase);
  const saved = await persistFiles(files);
  try {
    return transaction(() => {
      const documentationId = uid();
      const stamp = nowIso();
      run(
        `INSERT INTO documentations (id, treatment_id, doc_date, phase, created_at) VALUES (?, ?, ?, ?, ?)`,
        documentationId,
        treatmentId,
        date,
        safePhase,
        stamp,
      );
      insertImages(documentationId, saved);
      run(
        `INSERT INTO plans (documentation_id, draft_text, confirmed_text, problem_order_json, updated_at) VALUES (?, '', '', '[]', ?)`,
        documentationId,
        stamp,
      );
      return { documentationId };
    });
  } catch (error) {
    for (const file of saved) removeFile(file.storagePath);
    throw error;
  }
}

export function requireDoc(id: string) {
  const row = get<DocRow>(
    `SELECT d.id, d.treatment_id, d.doc_date, d.phase, d.created_at, t.patient_id AS patient_id
     FROM documentations d JOIN treatments t ON t.id = d.treatment_id WHERE d.id = ?`,
    id,
  );
  if (!row) throw new HttpError(404, "Documentação não encontrada.");
  return row;
}

function measuredMap(documentationId: string) {
  const rows = all<{ code: string; measured: number | null; uncertain: number }>(
    `SELECT code, measured, uncertain FROM ceph_measurements WHERE documentation_id = ?`,
    documentationId,
  );
  const measured: Record<string, number | null> = {};
  const uncertain: Record<string, boolean> = {};
  for (const row of rows) {
    measured[row.code] = row.measured;
    uncertain[row.code] = row.uncertain === 1;
  }
  return { measured, uncertain };
}

function storedConclusions(documentationId: string): StoredConclusion[] {
  return all<{ key: string; value: string; is_problem: number; manual: number }>(
    `SELECT key, value, is_problem, manual FROM ceph_conclusions WHERE documentation_id = ?`,
    documentationId,
  ).map((row) => ({ key: row.key, value: row.value, isProblem: row.is_problem === 1, manual: row.manual === 1 }));
}

function answersOf(documentationId: string) {
  const rows = all<{ question_id: string; value_json: string }>(`SELECT question_id, value_json FROM answers WHERE documentation_id = ?`, documentationId);
  const answers: Record<string, AnswerValue> = {};
  for (const row of rows) answers[row.question_id] = parseJson<AnswerValue>(row.value_json, {});
  return answers;
}

function progressOf(documentationId: string) {
  const rows = all<{ stage: number; status: "pending" | "draft" | "complete" }>(
    `SELECT stage, status FROM stage_progress WHERE documentation_id = ?`,
    documentationId,
  );
  const progress: Record<number, "pending" | "draft" | "complete"> = {};
  for (const stage of STAGES) progress[stage.id] = "pending";
  for (const row of rows) progress[row.stage] = row.status;
  return progress;
}

function imagesOf(documentationId: string): ImageDTO[] {
  return all<{ id: string; original_name: string; classification: string }>(
    `SELECT id, original_name, classification FROM images WHERE documentation_id = ? ORDER BY created_at`,
    documentationId,
  ).map((image) => ({
    id: image.id,
    url: `/api/images/${image.id}`,
    name: image.original_name,
    classification: image.classification,
    classificationLabel: imageClassLabel(image.classification),
  }));
}

function complaints(): ComplaintDTO[] {
  return all<{ id: string; label: string; scope: "institucional" | "pessoal" }>(
    `SELECT id, label, scope FROM complaints WHERE status = 'aprovado' ORDER BY scope, label COLLATE NOCASE`,
  );
}

function ensureConclusions(documentationId: string, factors: CephFactorDef[], measured: Record<string, number | null>) {
  const engine = engineConclusions(factors, measured);
  const saved = new Map(storedConclusions(documentationId).map((row) => [row.key, row]));
  const stamp = nowIso();
  for (const [key, row] of Object.entries(engine.byKey)) {
    const current = saved.get(key);
    if (current?.manual) continue;
    run(
      `INSERT INTO ceph_conclusions (documentation_id, key, value, is_problem, manual, updated_at)
       VALUES (?, ?, ?, ?, 0, ?)
       ON CONFLICT(documentation_id, key) DO UPDATE SET value = excluded.value, is_problem = excluded.is_problem, manual = 0, updated_at = excluded.updated_at`,
      documentationId,
      key,
      row.value,
      row.problem ? 1 : 0,
      stamp,
    );
  }
  for (const row of saved.values()) {
    if (row.manual || engine.byKey[row.key]) continue;
    run(`DELETE FROM ceph_conclusions WHERE documentation_id = ? AND key = ? AND manual = 0`, documentationId, row.key);
  }
  const meta = get<{ growth_manual: number; growth_direction: string; cervical_stage: string }>(
    `SELECT growth_manual, growth_direction, cervical_stage FROM ceph_meta WHERE documentation_id = ?`,
    documentationId,
  );
  const suggestion = suggestGrowth(engine.byCode.FMA?.z ?? null);
  if (!meta) {
    run(
      `INSERT INTO ceph_meta (documentation_id, cervical_stage, growth_direction, growth_manual) VALUES (?, '', ?, 0)`,
      documentationId,
      suggestion ?? "",
    );
  } else if (meta.growth_manual !== 1) {
    run(`UPDATE ceph_meta SET growth_direction = ? WHERE documentation_id = ?`, suggestion ?? "", documentationId);
  }
  return engine;
}

function recordRun(documentationId: string, versions: { id: string; code: string; version: number }[]) {
  run(`INSERT INTO analysis_runs (id, documentation_id, rules_json, created_at) VALUES (?, ?, ?, ?)`, uid(), documentationId, JSON.stringify(versions), nowIso());
}

function buildCeph(documentationId: string, factors: CephFactorDef[], birth: string): CephDTO {
  void birth;
  const { measured, uncertain } = measuredMap(documentationId);
  const engine = engineConclusions(factors, measured);
  const saved = new Map(storedConclusions(documentationId).map((row) => [row.key, row]));
  const rows = factors.map((factor) => {
    const interpreted = engine.byCode[factor.code];
    const value = measured[factor.code];
    return {
      code: factor.code,
      uiName: factor.uiName,
      section: factor.section,
      sectionLabel: SECTION_LABELS[factor.section] ?? factor.section,
      normLabel: formatNorm(factor),
      unit: factor.unit,
      measured: value ?? null,
      uncertain: uncertain[factor.code] ?? false,
      deviation: interpreted?.deviation ?? "–",
      meaning: interpreted?.meaning ?? "",
      level: interpreted?.level ?? null,
      z: interpreted?.z ?? null,
    };
  });
  const conclusions: ConclusionDTO[] = [];
  for (const row of CONCLUSION_ROWS) {
    if (row.from === "SOFT") {
      if (!factors.some((factor) => ["LABSUP", "LABINF", "PG"].includes(factor.code))) continue;
    } else if (!factors.some((factor) => factor.code === row.from)) continue;
    const engineRow = engine.byKey[row.key];
    const manualRow = saved.get(row.key);
    const manual = Boolean(manualRow?.manual);
    const value = manual ? manualRow?.value ?? "" : engineRow?.value ?? "";
    const options = [...new Set([...(engineRow?.options ?? []), value].filter(Boolean))];
    conclusions.push({
      key: row.key,
      label: row.label,
      value,
      engineValue: engineRow?.value ?? "",
      isProblem: manual ? Boolean(manualRow?.isProblem) : Boolean(engineRow?.problem),
      manual,
      level: engineRow?.level ?? null,
      options,
    });
  }
  const meta = get<{ cervical_stage: string; growth_direction: string }>(
    `SELECT cervical_stage, growth_direction FROM ceph_meta WHERE documentation_id = ?`,
    documentationId,
  );
  return {
    rows,
    conclusions,
    cervicalStage: meta?.cervical_stage ?? "",
    growthDirection: meta?.growth_direction ?? "",
    growthSuggestion: suggestGrowth(engine.byCode.FMA?.z ?? null),
    factors,
  };
}

function buildPlan(documentationId: string): PlanDTO {
  const doc = requireDoc(documentationId);
  const bundle = approvedBundle();
  const { measured } = measuredMap(documentationId);
  const answers = answersOf(documentationId);
  const progress = progressOf(documentationId);
  const plan = get<{ draft_text: string; confirmed_text: string; confirmed_at: string | null; problem_order_json: string; chat_json: string; walk_step: number; review_json: string }>(
    `SELECT draft_text, confirmed_text, confirmed_at, problem_order_json, chat_json, walk_step, review_json FROM plans WHERE documentation_id = ?`,
    documentationId,
  );
  const order = parseJson<string[]>(plan?.problem_order_json, []);
  const { problems } = buildProblems({
    answers,
    factors: bundle.factors,
    measured,
    storedConclusions: storedConclusions(documentationId),
    clinicalRules: bundle.clinical,
    visibilityRules: bundle.visibility,
    protocols: bundle.protocols,
    order,
  });
  const missing = missingDiagnosis(progress, bundle.factors, measured);
  void doc;
  const review = reviewOf(plan?.review_json, problems);
  const source = `${JSON.stringify(answers)} ${problems.map(problemLabel).join(" ")}`.toLowerCase();
  review.notas = Object.fromEntries(Object.entries(review.notas).map(([id, nota]) => [id, scrubInvented(nota, source)]));
  return {
    unlocked: missing.length === 0,
    missing,
    problems,
    draft: plan?.draft_text ?? "",
    confirmedAt: plan?.confirmed_at ?? null,
    confirmedText: plan?.confirmed_text ?? "",
    order,
    messages: readMessages(plan?.chat_json),
    walk: Number(plan?.walk_step ?? 0),
    review,
  };
}

function scrubInvented(note: string, source: string) {
  const banned = ["mordida aberta", "extração", "extracao", "cirurgia", "apinhamento"];
  return note
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => banned.every((word) => !sentence.toLowerCase().includes(word) || source.includes(word)))
    .join(" ")
    .trim();
}

function reviewOf(raw: string | null | undefined, problems: PlanProblem[]) {
  const review = parseReview(parseJson(raw, {}));
  const ids = new Set(problems.map((problem) => problem.id));
  const keep = <T,>(map: Record<string, T>) => Object.fromEntries(Object.entries(map).filter(([id]) => ids.has(id)));
  return {
    ...review,
    notas: keep(review.notas),
    considera: keep(review.considera),
    fora: keep(review.fora),
  };
}

function problemLabel(problem: PlanProblem) {
  return problem.detail ? `${problem.title}: ${problem.detail}` : problem.title;
}

function decisionOf(plan: PlanDTO) {
  const review = plan.review;
  const pack = (problem: PlanProblem) => ({
    id: problem.id,
    etapa: problem.stageTitle,
    achado: problemLabel(problem),
    nota: review.notas[problem.id] ?? "",
  });
  return {
    problemasNoPlano: plan.problems.filter((problem) => review.considera[problem.id] !== false && review.fora[problem.id] !== true).map(pack),
    foraDoPlano: plan.problems.filter((problem) => review.considera[problem.id] !== false && review.fora[problem.id] === true).map(pack),
    naoConsiderou: plan.problems.filter((problem) => review.considera[problem.id] === false).map(pack),
    alternativaEscolhida: review.alternativas.find((item) => item.id === review.escolhida) ?? null,
    leituraDaAnalise: review.leitura,
  };
}

function readMessages(raw: string | null | undefined): PlanMessage[] {
  const parsed = parseJson<PlanMessage[]>(raw, []);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((message) => message && (message.role === "assistant" || message.role === "clinician") && typeof message.text === "string" && message.text.trim())
    .slice(-40)
    .map((message) => ({ role: message.role, text: message.text.trim().slice(0, 20000) }));
}

function planContext(documentationId: string, plan: PlanDTO) {
  const doc = requireDoc(documentationId);
  const patient = requirePatient(doc.patient_id);
  const meta = get<{ cervical_stage: string; growth_direction: string }>(
    `SELECT cervical_stage, growth_direction FROM ceph_meta WHERE documentation_id = ?`,
    documentationId,
  );
  const growth = GROWTH_OPTIONS.find((item) => item.id === meta?.growth_direction)?.label ?? "";
  const bundle = approvedBundle();
  const ceph = buildCeph(documentationId, bundle.factors, patient.birth_date);
  const answers = answersOf(documentationId);
  const ctx: AnswerContext = {
    answers,
    cephMeanings: Object.fromEntries(ceph.rows.filter((row) => row.meaning).map((row) => [row.code, row.meaning])),
    visibilityRules: bundle.visibility,
  };
  return {
    paciente: {
      idade: ageLabel(patient.birth_date, dateFromISO(doc.doc_date)),
      sexo: sexLabel(patient.sex),
      fase: phaseLabel(doc.phase),
      crescimento: growth,
      cervical: meta?.cervical_stage || "",
    },
    metodologia: approvedGuidance(),
    quadro: {
      cefalometria: ceph.conclusions.filter((row) => row.value).map((row) => ({
        leitura: row.label,
        resultado: row.value,
        problema: row.isProblem,
      })),
      leituraDoPerfil: profileReading({
        conclusions: ceph.conclusions.map((row) => ({ key: row.key, value: row.value })),
        rows: ceph.rows.map((row) => ({ code: row.code, measured: row.measured, uncertain: row.uncertain })),
      }),
      respostas: QUESTIONS.filter((question) => isQuestionVisible(question, ctx) && answers[question.id]).map((question) => ({
        etapa: stageTitle(question.stage),
        resposta: answerReading(question, answers[question.id]),
      })).filter((row) => row.resposta),
    },
    achados: plan.problems.map((problem) => ({
      etapa: problem.stageTitle,
      achado: problemLabel(problem),
      protocolosDesteAchado: problem.protocols.map((protocol) => protocol.title),
    })),
    decisao: decisionOf(plan),
  };
}

function writeChat(documentationId: string, messages: PlanMessage[], draft: string) {
  run(
    `UPDATE plans SET chat_json = ?, draft_text = ?, updated_at = ? WHERE documentation_id = ?`,
    JSON.stringify(messages),
    draft.slice(0, 16000),
    nowIso(),
    documentationId,
  );
}

export function loadWorkspace(documentationId: string): WorkspaceDTO {
  const doc = requireDoc(documentationId);
  const patient = requirePatient(doc.patient_id);
  const treatment = get<{ id: string; number: number; created_at: string }>(`SELECT id, number, created_at FROM treatments WHERE id = ?`, doc.treatment_id);
  if (!treatment) throw new HttpError(404, "Planejamento não encontrado.");
  const docs = all<{ id: string; doc_date: string; phase: string }>(
    `SELECT id, doc_date, phase FROM documentations WHERE treatment_id = ? ORDER BY doc_date, created_at`,
    doc.treatment_id,
  );
  const bundle = approvedBundle();
  return {
    patient: toPatient(patient),
    treatment: { id: treatment.id, number: treatment.number, label: planLabel(treatment.number), createdLabel: formatLocal(treatment.created_at) },
    documentations: docs.map((item) => docDTO(item, patient.birth_date)),
    activeId: documentationId,
    images: imagesOf(documentationId),
    answers: answersOf(documentationId),
    progress: progressOf(documentationId),
    ceph: buildCeph(documentationId, bundle.factors, patient.birth_date),
    plan: buildPlan(documentationId),
    complaints: complaints(),
  };
}

export function saveAnswer(documentationId: string, questionId: string, value: AnswerValue) {
  requireDoc(documentationId);
  const question = questionById(questionId);
  if (!question) throw new HttpError(400, "Pergunta desconhecida.");
  const raw = JSON.stringify(value ?? {});
  if (raw.length > 20000) throw new HttpError(400, "Resposta grande demais.");
  const stamp = nowIso();
  run(
    `INSERT INTO answers (documentation_id, question_id, value_json, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(documentation_id, question_id) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
    documentationId,
    questionId,
    raw,
    stamp,
  );
  const status = get<{ status: string }>(`SELECT status FROM stage_progress WHERE documentation_id = ? AND stage = ?`, documentationId, question.stage);
  if (!status) {
    run(`INSERT INTO stage_progress (documentation_id, stage, status, updated_at) VALUES (?, ?, 'draft', ?)`, documentationId, question.stage, stamp);
  } else if (status.status === "pending") {
    run(`UPDATE stage_progress SET status = 'draft', updated_at = ? WHERE documentation_id = ? AND stage = ?`, stamp, documentationId, question.stage);
  }
}

function answerContext(documentationId: string): AnswerContext {
  const bundle = approvedBundle();
  const { measured } = measuredMap(documentationId);
  const { meanings } = buildProblems({
    answers: answersOf(documentationId),
    factors: bundle.factors,
    measured,
    storedConclusions: storedConclusions(documentationId),
    visibilityRules: bundle.visibility,
    clinicalRules: bundle.clinical,
    protocols: [],
  });
  return { answers: answersOf(documentationId), cephMeanings: meanings, visibilityRules: bundle.visibility };
}

export function saveStage(documentationId: string, stage: number, mode: "draft" | "complete") {
  requireDoc(documentationId);
  if (!STAGES.some((item) => item.id === stage)) throw new HttpError(400, "Etapa desconhecida.");
  const bundle = approvedBundle();
  const { measured } = measuredMap(documentationId);
  let errors: string[] = [];
  if (stage === 1) {
    if (bundle.factors.some((factor) => factor.code === "FMA") && measured.FMA == null) errors.push("Preencha FMA.");
    if (bundle.factors.some((factor) => factor.code === "ANB") && measured.ANB == null) errors.push("Preencha ANB.");
  } else {
    errors = stageErrorMessages(stage, answerContext(documentationId), QUESTIONS);
  }
  if (mode === "complete" && errors.length) {
    throw new HttpError(400, stage === 1 && errors.length > 1 ? "Preencha FMA e ANB." : errors[0]);
  }
  const current = get<{ status: string }>(`SELECT status FROM stage_progress WHERE documentation_id = ? AND stage = ?`, documentationId, stage);
  const status = mode === "complete" ? "complete" : errors.length ? "draft" : current?.status === "complete" ? "complete" : "draft";
  const stamp = nowIso();
  run(
    `INSERT INTO stage_progress (documentation_id, stage, status, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(documentation_id, stage) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at`,
    documentationId,
    stage,
    status,
    stamp,
  );
  return { progress: progressOf(documentationId), plan: buildPlan(documentationId) };
}

export function saveMeasurement(documentationId: string, code: string, measured: number | null, uncertain = false) {
  requireDoc(documentationId);
  const bundle = approvedBundle();
  const factor = bundle.factors.find((item) => item.code === code);
  if (!factor) throw new HttpError(400, "Esta medida não tem regra aprovada.");
  if (measured != null && Math.abs(measured) > 400) throw new HttpError(400, "Valor fora do intervalo aceito.");
  const stamp = nowIso();
  if (measured == null) {
    run(`DELETE FROM ceph_measurements WHERE documentation_id = ? AND code = ?`, documentationId, code);
  } else {
    run(
      `INSERT INTO ceph_measurements (documentation_id, code, measured, uncertain, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(documentation_id, code) DO UPDATE SET measured = excluded.measured, uncertain = excluded.uncertain, updated_at = excluded.updated_at`,
      documentationId,
      code,
      measured,
      uncertain ? 1 : 0,
      stamp,
    );
  }
  const { measured: map } = measuredMap(documentationId);
  ensureConclusions(documentationId, bundle.factors, map);
  recordRun(documentationId, bundle.versions);
  if ((code === "FMA" || code === "ANB") && measured == null) {
    run(
      `UPDATE stage_progress SET status = 'draft', updated_at = ? WHERE documentation_id = ? AND stage = 1 AND status = 'complete'`,
      stamp,
      documentationId,
    );
  }
  const patient = requirePatient(requireDoc(documentationId).patient_id);
  return { ceph: buildCeph(documentationId, bundle.factors, patient.birth_date), plan: buildPlan(documentationId), progress: progressOf(documentationId) };
}

export function saveCephMeta(documentationId: string, cervicalStage: string, growthDirection: string) {
  requireDoc(documentationId);
  const cervical = ["", "CS1", "CS2", "CS3", "CS4", "CS5", "CS6"].includes(cervicalStage) ? cervicalStage : "";
  const growth = ["", "horizontal", "equilibrado", "vertical", "muito_desfavoravel"].includes(growthDirection) ? growthDirection : "";
  const bundle = approvedBundle();
  const { measured } = measuredMap(documentationId);
  const suggestion = suggestGrowth(engineConclusions(bundle.factors, measured).byCode.FMA?.z ?? null) ?? "";
  const manual = growth !== suggestion ? 1 : 0;
  run(
    `INSERT INTO ceph_meta (documentation_id, cervical_stage, growth_direction, growth_manual) VALUES (?, ?, ?, ?)
     ON CONFLICT(documentation_id) DO UPDATE SET cervical_stage = excluded.cervical_stage, growth_direction = excluded.growth_direction, growth_manual = excluded.growth_manual`,
    documentationId,
    cervical,
    growth,
    manual,
  );
  return { cervicalStage: cervical, growthDirection: growth };
}

export function openTreatment(treatmentId: string, docId?: string) {
  const treatment = get<{ id: string }>(`SELECT id FROM treatments WHERE id = ?`, treatmentId);
  if (!treatment) return null;
  const docs = all<{ id: string }>(`SELECT id FROM documentations WHERE treatment_id = ? ORDER BY doc_date, created_at`, treatmentId);
  const active = docs.find((doc) => doc.id === docId) ?? docs[docs.length - 1];
  if (!active) return null;
  return loadWorkspace(active.id);
}

export function saveConclusion(documentationId: string, key: string, value: string, isProblem: boolean) {
  requireDoc(documentationId);
  if (!CONCLUSION_ROWS.some((row) => row.key === key)) throw new HttpError(400, "Conclusão desconhecida.");
  const bundle = approvedBundle();
  const { measured } = measuredMap(documentationId);
  const engine = engineConclusions(bundle.factors, measured).byKey[key];
  const stamp = nowIso();
  const text = value.trim().slice(0, 400);
  run(
    `INSERT INTO ceph_conclusions (documentation_id, key, value, is_problem, manual, updated_at) VALUES (?, ?, ?, ?, 1, ?)
     ON CONFLICT(documentation_id, key) DO UPDATE SET value = excluded.value, is_problem = excluded.is_problem, manual = 1, updated_at = excluded.updated_at`,
    documentationId,
    key,
    text,
    isProblem ? 1 : 0,
    stamp,
  );
  const engineValue = engine?.value ?? "";
  if (text !== engineValue) {
    const last = get<{ clinician_value: string }>(
      `SELECT clinician_value FROM divergences WHERE documentation_id = ? AND factor_key = ? ORDER BY created_at DESC LIMIT 1`,
      documentationId,
      key,
    );
    if (last?.clinician_value !== text) {
      run(
        `INSERT INTO divergences (id, documentation_id, factor_key, engine_value, clinician_value, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
        uid(),
        documentationId,
        key,
        engineValue,
        text,
        stamp,
      );
    }
  }
  const patient = requirePatient(requireDoc(documentationId).patient_id);
  return { ceph: buildCeph(documentationId, bundle.factors, patient.birth_date), plan: buildPlan(documentationId) };
}

export function restoreConclusion(documentationId: string, key: string) {
  requireDoc(documentationId);
  run(`UPDATE ceph_conclusions SET manual = 0 WHERE documentation_id = ? AND key = ?`, documentationId, key);
  const bundle = approvedBundle();
  const { measured } = measuredMap(documentationId);
  ensureConclusions(documentationId, bundle.factors, measured);
  const patient = requirePatient(requireDoc(documentationId).patient_id);
  return { ceph: buildCeph(documentationId, bundle.factors, patient.birth_date), plan: buildPlan(documentationId) };
}

export async function addImages(documentationId: string, files: File[]) {
  requireDoc(documentationId);
  const saved = await persistFiles(files);
  try {
    transaction(() => insertImages(documentationId, saved));
  } catch (error) {
    for (const file of saved) removeFile(file.storagePath);
    throw error;
  }
  return imagesOf(documentationId);
}

export function updateImage(id: string, classification: string) {
  const image = get<{ id: string; documentation_id: string }>(`SELECT id, documentation_id FROM images WHERE id = ?`, id);
  if (!image) throw new HttpError(404, "Imagem não encontrada.");
  const allowed = ["UNCLASSIFIED", "LATERAL_XRAY", "FRONTAL_XRAY", "PANORAMIC", "FRONT_PHOTO", "PROFILE_PHOTO", "INTRAORAL"];
  if (!allowed.includes(classification)) throw new HttpError(400, "Classificação desconhecida.");
  run(`UPDATE images SET classification = ? WHERE id = ?`, classification, id);
  return imagesOf(image.documentation_id);
}

export function deleteImage(id: string) {
  const image = get<{ id: string; documentation_id: string; storage_path: string }>(
    `SELECT id, documentation_id, storage_path FROM images WHERE id = ?`,
    id,
  );
  if (!image) throw new HttpError(404, "Imagem não encontrada.");
  run(`DELETE FROM images WHERE id = ?`, id);
  removeFile(image.storage_path);
  return imagesOf(image.documentation_id);
}

export function imageFile(id: string) {
  const image = get<{ storage_path: string; mime: string; original_name: string }>(
    `SELECT storage_path, mime, original_name FROM images WHERE id = ?`,
    id,
  );
  if (!image) throw new HttpError(404, "Imagem não encontrada.");
  const bytes = readFile(image.storage_path);
  if (!bytes) throw new HttpError(404, "Arquivo da imagem não encontrado.");
  return { bytes, mime: image.mime, name: image.original_name };
}

export async function extractCeph(documentationId: string, imageId: string, classify: boolean) {
  const doc = requireDoc(documentationId);
  const image = get<{ id: string; storage_path: string; mime: string; classification: string }>(
    `SELECT id, storage_path, mime, classification FROM images WHERE id = ? AND documentation_id = ?`,
    imageId,
    documentationId,
  );
  if (!image) throw new HttpError(404, "Imagem não encontrada.");
  if (image.classification !== "LATERAL_XRAY") {
    if (!classify) throw new HttpError(400, "Classifique a imagem como telerradiografia lateral.");
    run(`UPDATE images SET classification = 'LATERAL_XRAY' WHERE id = ?`, image.id);
  }
  const bytes = readFile(image.storage_path);
  if (!bytes) throw new HttpError(404, "Arquivo da imagem não encontrado.");
  const extracted = await extractMeasures(bytes, image.mime);
  run(
    `INSERT INTO ceph_extractions (id, documentation_id, image_id, raw_json, created_at) VALUES (?, ?, ?, ?, ?)`,
    uid(),
    documentationId,
    image.id,
    JSON.stringify(extracted),
    nowIso(),
  );
  const bundle = approvedBundle();
  let filled = 0;
  const stamp = nowIso();
  for (const [code, item] of Object.entries(extracted)) {
    if (!bundle.factors.some((factor) => factor.code === code) || item.value == null) continue;
    run(
      `INSERT INTO ceph_measurements (documentation_id, code, measured, uncertain, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(documentation_id, code) DO UPDATE SET measured = excluded.measured, uncertain = excluded.uncertain, updated_at = excluded.updated_at`,
      documentationId,
      code,
      item.value,
      item.uncertain ? 1 : 0,
      stamp,
    );
    filled += 1;
  }
  const { measured } = measuredMap(documentationId);
  ensureConclusions(documentationId, bundle.factors, measured);
  recordRun(documentationId, bundle.versions);
  const patient = requirePatient(doc.patient_id);
  return {
    filled,
    ceph: buildCeph(documentationId, bundle.factors, patient.birth_date),
    plan: buildPlan(documentationId),
    images: imagesOf(documentationId),
  };
}

function setWalk(documentationId: string, step: number) {
  run(`UPDATE plans SET walk_step = ?, updated_at = ? WHERE documentation_id = ?`, Math.max(0, Math.round(step)), nowIso(), documentationId);
}

export function savePlan(documentationId: string, input: { draft?: string; order?: string[]; confirm?: boolean; proposal?: unknown }) {
  requireDoc(documentationId);
  const current = buildPlan(documentationId);
  if (!current.unlocked) throw new HttpError(400, "O plano abre depois do diagnóstico concluído.");
  let draft = (input.draft ?? current.draft).slice(0, 16000);
  if (input.proposal !== undefined) {
    const parsed = parseProposal(typeof input.proposal === "string" ? input.proposal : JSON.stringify(input.proposal));
    if (!parsed) throw new HttpError(400, "Não consegui guardar esse texto do plano.");
    const messages = current.messages.slice();
    let replaced = false;
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      if (messages[index].role === "assistant") {
        messages[index] = { role: "assistant", text: JSON.stringify(parsed) };
        replaced = true;
        break;
      }
    }
    if (!replaced) messages.push({ role: "assistant", text: JSON.stringify(parsed) });
    draft = proposalText(parsed);
    writeChat(documentationId, messages, draft);
  }
  const order = Array.isArray(input.order) ? input.order.map(String).slice(0, 200) : current.order;
  const stamp = nowIso();
  const confirm = Boolean(input.confirm);
  run(
    `INSERT INTO plans (documentation_id, draft_text, confirmed_text, confirmed_at, problem_order_json, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(documentation_id) DO UPDATE SET
       draft_text = excluded.draft_text,
       confirmed_text = CASE WHEN ? = 1 THEN excluded.draft_text ELSE plans.confirmed_text END,
       confirmed_at = CASE WHEN ? = 1 THEN ? ELSE plans.confirmed_at END,
       problem_order_json = excluded.problem_order_json,
       updated_at = excluded.updated_at`,
    documentationId,
    draft,
    confirm ? draft : current.confirmedText,
    confirm ? stamp : current.confirmedAt,
    JSON.stringify(order),
    stamp,
    confirm ? 1 : 0,
    confirm ? 1 : 0,
    stamp,
  );
  return buildPlan(documentationId);
}

export async function generateDraft(documentationId: string) {
  return planChat(documentationId, "", true);
}

export async function planChat(documentationId: string, text: string, restart = false) {
  const plan = buildPlan(documentationId);
  if (!plan.unlocked) throw new HttpError(400, "Conclua o diagnóstico antes de abrir a proposta.");
  const clean = text.trim().slice(0, 4000);
  const previous = restart ? [] : plan.messages;
  if (!clean && previous.length && !restart) return plan;
  if (previous.length >= 40) throw new HttpError(400, "Esta conversa já está longa. Confirme o plano ou abra outra documentação.");
  const history = clean ? [...previous, { role: "clinician" as const, text: clean }] : previous;
  const reply = await draftPlanText(planContext(documentationId, plan), history, "plano inteiro, análise e todas as fases juntas");
  const proposal = parseProposal(reply);
  if (!proposal) throw new HttpError(502, "A proposta não veio em camadas. Tente de novo.");
  proposal.concorda = false;
  const messages = [...history, { role: "assistant" as const, text: JSON.stringify(proposal) }];
  writeChat(documentationId, messages, proposalText(proposal));
  const review = plan.review;
  review.planoBase = review.escolhida;
  writeReview(documentationId, review);
  if (restart) setWalk(documentationId, 0);
  return buildPlan(documentationId);
}

function modelJson(text: string) {
  const cleaned = text.trim().replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```$/, "").trim();
  return JSON.parse(cleaned) as unknown;
}

function writeReview(documentationId: string, review: CaseReview) {
  run(`UPDATE plans SET review_json = ?, updated_at = ? WHERE documentation_id = ?`, JSON.stringify(review), nowIso(), documentationId);
}

export function saveCaseReview(documentationId: string, input: { considera?: Record<string, boolean>; fora?: Record<string, boolean>; order?: string[]; escolhida?: string }) {
  const current = buildPlan(documentationId);
  if (!current.unlocked) throw new HttpError(400, "O plano abre depois do diagnóstico concluído.");
  const ids = new Set(current.problems.map((problem) => problem.id));
  const review = current.review;
  for (const [id, value] of Object.entries(input.considera ?? {})) {
    if (ids.has(id)) review.considera[id] = Boolean(value);
  }
  for (const [id, value] of Object.entries(input.fora ?? {})) {
    if (ids.has(id)) review.fora[id] = Boolean(value);
  }
  if (typeof input.escolhida === "string" && review.alternativas.some((item) => item.id === input.escolhida)) review.escolhida = input.escolhida;
  writeReview(documentationId, review);
  if (Array.isArray(input.order)) {
    const order = input.order.map(String).filter((id) => ids.has(id)).slice(0, 200);
    run(`UPDATE plans SET problem_order_json = ?, updated_at = ? WHERE documentation_id = ?`, JSON.stringify(order), nowIso(), documentationId);
  }
  return buildPlan(documentationId);
}

export async function generateProblemNotes(documentationId: string) {
  const plan = buildPlan(documentationId);
  if (!plan.unlocked) throw new HttpError(400, "Conclua o diagnóstico antes de ler os problemas.");
  if (!plan.problems.length) throw new HttpError(400, "Não há sim nem problema cefalométrico para ler.");
  const listed = plan.problems.map((problem) => ({ id: problem.id, etapa: problem.stageTitle, achado: problemLabel(problem) }));
  const reply = await draftProblemNotes(planContext(documentationId, plan), listed);
  let notes: Record<string, string> = {};
  try {
    notes = parseNoteItems(modelJson(reply));
  } catch {
    throw new HttpError(502, "A leitura dos problemas não veio em lista. Tente de novo.");
  }
  const known = new Set(listed.map((item) => item.id));
  const review = plan.review;
  for (const [id, nota] of Object.entries(notes)) {
    if (known.has(id)) review.notas[id] = nota;
  }
  if (!Object.keys(review.notas).length) throw new HttpError(502, "A leitura não citou os problemas deste caso.");
  writeReview(documentationId, review);
  return buildPlan(documentationId);
}

export async function generateCaseOptions(documentationId: string) {
  const plan = buildPlan(documentationId);
  if (!plan.unlocked) throw new HttpError(400, "Conclua o diagnóstico antes da análise.");
  const kept = keptIds(plan.problems, plan.review);
  if (!kept.length) throw new HttpError(400, "Marque ao menos um problema para entrar no plano.");
  const reply = await draftCaseOptions(planContext(documentationId, plan));
  let parsed: ReturnType<typeof parseReview>;
  try {
    const raw = modelJson(reply);
    const row = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    parsed = parseReview({ alternativas: row.alternativas, leitura: row.leitura });
  } catch {
    throw new HttpError(502, "As alternativas não vieram em lista. Tente de novo.");
  }
  if (parsed.alternativas.length < 2) throw new HttpError(502, "A análise não trouxe alternativas suficientes. Tente de novo.");
  const review = plan.review;
  review.alternativas = parsed.alternativas.map((item, index) => ({ ...item, id: `alt-${index + 1}` }));
  review.leitura = parsed.leitura;
  review.escolhida = review.alternativas.find((item) => item.melhor)?.id ?? review.alternativas[0].id;
  review.base = kept;
  writeReview(documentationId, review);
  return buildPlan(documentationId);
}

export function createPersonalComplaint(label: string) {
  const clean = label.trim().replace(/\s+/g, " ");
  if (clean.length < 2 || clean.length > 80) throw new HttpError(400, "Escreva a queixa em até 80 caracteres.");
  const existing = get<{ id: string; label: string; scope: "institucional" | "pessoal"; status: string }>(
    `SELECT id, label, scope, status FROM complaints WHERE lower(label) = lower(?) AND status = 'aprovado' LIMIT 1`,
    clean,
  );
  if (existing) return { id: existing.id, label: existing.label, scope: existing.scope };
  const id = uid();
  run(`INSERT INTO complaints (id, label, scope, status, created_at) VALUES (?, ?, 'pessoal', 'aprovado', ?)`, id, clean, nowIso());
  return { id, label: clean, scope: "pessoal" as const };
}

export function cephPreview(factor: CephFactorDef, measured: number) {
  return interpretMeasure(factor, measured);
}
