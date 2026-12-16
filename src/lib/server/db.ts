import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { CEPH_FACTORS } from "../domain/ceph";

const root = path.resolve(process.cwd(), "data");

function ensureRoot() {
  fs.mkdirSync(root, { recursive: true });
  fs.mkdirSync(path.join(root, "uploads"), { recursive: true });
  fs.mkdirSync(path.join(root, "photos"), { recursive: true });
}

export function resolveData(rel: string) {
  ensureRoot();
  const full = path.resolve(root, rel);
  const relative = path.relative(root, full);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("Caminho inválido.");
  }
  return full;
}

const globalForDb = globalThis as unknown as { gpexDb?: DatabaseSync };

function open() {
  ensureRoot();
  const database = new DatabaseSync(path.join(root, "gpex.db"));
  database.exec("PRAGMA foreign_keys = ON");
  database.exec("PRAGMA journal_mode = WAL");
  database.exec("PRAGMA busy_timeout = 4000");
  return database;
}

export const db = globalForDb.gpexDb ?? open();
globalForDb.gpexDb = db;

export type SqlValue = string | number | bigint | null | Uint8Array;

function plainRow<T>(row: T): T {
  if (!row || typeof row !== "object") return row;
  return { ...(row as Record<string, unknown>) } as T;
}

export function all<T>(sql: string, ...params: SqlValue[]) {
  return (db.prepare(sql).all(...params) as T[]).map(plainRow);
}

export function get<T>(sql: string, ...params: SqlValue[]) {
  const row = db.prepare(sql).get(...params) as T | undefined;
  return row === undefined ? undefined : plainRow(row);
}

export function run(sql: string, ...params: SqlValue[]) {
  return db.prepare(sql).run(...params);
}

export function transaction<T>(fn: () => T) {
  db.exec("BEGIN");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      /* already closed */
    }
    throw error;
  }
}

export function nowIso() {
  return new Date().toISOString();
}

export function uid() {
  return crypto.randomUUID();
}

export function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('clinico','metodologia')),
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS patients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  birth_date TEXT NOT NULL,
  sex TEXT NOT NULL CHECK(sex IN ('M','F')),
  phone TEXT NOT NULL DEFAULT '',
  photo_path TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS treatments (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  number INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('ACTIVE','COMPLETED','CANCELLED')),
  created_at TEXT NOT NULL,
  UNIQUE(patient_id, number)
);
CREATE TABLE IF NOT EXISTS documentations (
  id TEXT PRIMARY KEY,
  treatment_id TEXT NOT NULL REFERENCES treatments(id) ON DELETE CASCADE,
  doc_date TEXT NOT NULL,
  phase TEXT NOT NULL CHECK(phase IN ('PRE','DURING','POST','RETENTION')),
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS images (
  id TEXT PRIMARY KEY,
  documentation_id TEXT NOT NULL REFERENCES documentations(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  original_name TEXT NOT NULL,
  mime TEXT NOT NULL,
  classification TEXT NOT NULL DEFAULT 'UNCLASSIFIED',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS answers (
  documentation_id TEXT NOT NULL REFERENCES documentations(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (documentation_id, question_id)
);
CREATE TABLE IF NOT EXISTS stage_progress (
  documentation_id TEXT NOT NULL REFERENCES documentations(id) ON DELETE CASCADE,
  stage INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending','draft','complete')),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (documentation_id, stage)
);
CREATE TABLE IF NOT EXISTS ceph_measurements (
  documentation_id TEXT NOT NULL REFERENCES documentations(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  measured REAL,
  uncertain INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (documentation_id, code)
);
CREATE TABLE IF NOT EXISTS ceph_meta (
  documentation_id TEXT PRIMARY KEY REFERENCES documentations(id) ON DELETE CASCADE,
  cervical_stage TEXT NOT NULL DEFAULT '',
  growth_direction TEXT NOT NULL DEFAULT '',
  growth_manual INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS ceph_conclusions (
  documentation_id TEXT NOT NULL REFERENCES documentations(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  value TEXT NOT NULL DEFAULT '',
  is_problem INTEGER NOT NULL DEFAULT 0,
  manual INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (documentation_id, key)
);
CREATE TABLE IF NOT EXISTS plans (
  documentation_id TEXT PRIMARY KEY REFERENCES documentations(id) ON DELETE CASCADE,
  draft_text TEXT NOT NULL DEFAULT '',
  confirmed_text TEXT NOT NULL DEFAULT '',
  confirmed_at TEXT,
  problem_order_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS rules (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  version INTEGER NOT NULL,
  purpose TEXT NOT NULL DEFAULT '',
  inputs TEXT NOT NULL DEFAULT '',
  formulas TEXT NOT NULL DEFAULT '',
  se_text TEXT NOT NULL DEFAULT '',
  entao_text TEXT NOT NULL DEFAULT '',
  classifications TEXT NOT NULL DEFAULT '',
  dependencies TEXT NOT NULL DEFAULT '',
  exceptions TEXT NOT NULL DEFAULT '',
  required_data TEXT NOT NULL DEFAULT '',
  foundation TEXT NOT NULL DEFAULT '',
  definition_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL CHECK(status IN ('rascunho','teste','aprovado','aposentado')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(code, version)
);
CREATE TABLE IF NOT EXISTS protocols (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  version INTEGER NOT NULL,
  title TEXT NOT NULL,
  objective TEXT NOT NULL DEFAULT '',
  alternatives_json TEXT NOT NULL DEFAULT '[]',
  limits_text TEXT NOT NULL DEFAULT '',
  contraindications TEXT NOT NULL DEFAULT '',
  linked_findings_json TEXT NOT NULL DEFAULT '[]',
  applies_when_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL CHECK(status IN ('rascunho','teste','aprovado','aposentado')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(code, version)
);
CREATE TABLE IF NOT EXISTS complaints (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  scope TEXT NOT NULL CHECK(scope IN ('institucional','pessoal')),
  status TEXT NOT NULL CHECK(status IN ('aprovado','aposentado')),
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS analysis_runs (
  id TEXT PRIMARY KEY,
  documentation_id TEXT NOT NULL REFERENCES documentations(id) ON DELETE CASCADE,
  rules_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS divergences (
  id TEXT PRIMARY KEY,
  documentation_id TEXT NOT NULL REFERENCES documentations(id) ON DELETE CASCADE,
  factor_key TEXT NOT NULL,
  engine_value TEXT NOT NULL DEFAULT '',
  clinician_value TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS test_cases (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  input_json TEXT NOT NULL,
  expected_json TEXT NOT NULL DEFAULT '{}',
  last_result_json TEXT,
  last_match INTEGER,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS rule_references (
  id TEXT PRIMARY KEY,
  rule_id TEXT NOT NULL REFERENCES rules(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ceph_extractions (
  id TEXT PRIMARY KEY,
  documentation_id TEXT NOT NULL REFERENCES documentations(id) ON DELETE CASCADE,
  image_id TEXT,
  raw_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
`);

const planColumns = all<{ name: string }>("PRAGMA table_info(plans)");
if (!planColumns.some((column) => column.name === "chat_json")) {
  db.exec("ALTER TABLE plans ADD COLUMN chat_json TEXT NOT NULL DEFAULT '[]'");
}
if (!planColumns.some((column) => column.name === "walk_step")) {
  db.exec("ALTER TABLE plans ADD COLUMN walk_step INTEGER NOT NULL DEFAULT 0");
}
if (!planColumns.some((column) => column.name === "review_json")) {
  db.exec("ALTER TABLE plans ADD COLUMN review_json TEXT NOT NULL DEFAULT '{}'");
}

function seedRules() {
  const stamp = nowIso();
  for (const factor of CEPH_FACTORS) {
    run(
      `INSERT INTO rules (
        id, code, version, purpose, inputs, formulas, se_text, entao_text, classifications,
        dependencies, exceptions, required_data, foundation, definition_json, status, created_at, updated_at
      ) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, '', '', ?, ?, ?, 'aprovado', ?, ?)`,
      uid(),
      factor.code,
      `Interpretar ${factor.uiName} pelo desvio padronizado.`,
      `${factor.uiName} medido`,
      `Z = (medido − ${factor.norm}) / ${factor.sd}`,
      "Neutro se |Z| < 1. Leve de 1 a menos de 2. Moderado de 2 a menos de 3. Severo a partir de 3. O sinal acompanha o lado da média.",
      "Preencher desvio, significado e a sugestão de problema. O clínico confirma.",
      factor.bands.map((band) => band.meaning).join("; "),
      factor.code === "FMA" || factor.code === "ANB" ? "Medida necessária para concluir a análise cefalométrica." : "",
      "Núcleo numérico do GPEX. Padrão e desvio padrão desta versão aprovada. O rótulo da faixa é interpretação inicial e só muda em nova versão aprovada.",
      JSON.stringify(factor),
      stamp,
      stamp,
    );
  }
}

function seedComplaints() {
  const stamp = nowIso();
  for (const label of ["Bruxismo", "Sorriso alto (gengival)", "Apinhamento"]) {
    run(
      `INSERT INTO complaints (id, label, scope, status, created_at) VALUES (?, ?, 'institucional', 'aprovado', ?)`,
      uid(),
      label,
      stamp,
    );
  }
}

const rulesReady = get<{ id: string }>(`SELECT id FROM rules WHERE code = 'LABSUP' AND version = 1`);
if (!rulesReady) transaction(() => seedRules());
const complaintsReady = get<{ id: string }>(`SELECT id FROM complaints WHERE scope = 'institucional' LIMIT 1`);
if (!complaintsReady) seedComplaints();
