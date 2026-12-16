import type { AnswerValue } from "./questions";
import type { CephFactorDef, Severity } from "./ceph";
import type { PlanProblem } from "./problems";
import type { CaseReview } from "./review";

export type PublicUser = {
  id: string;
  name: string;
  email: string;
  role: "clinico" | "metodologia";
};

export type PatientDTO = {
  id: string;
  name: string;
  birthDate: string;
  birthLabel: string;
  sex: "M" | "F";
  phone: string;
  ageLabel: string;
  photoUrl: string | null;
};

export type DocumentationDTO = {
  id: string;
  dateISO: string;
  dateLabel: string;
  phase: string;
  phaseLabel: string;
  ageLabel: string;
  selectorLabel: string;
};

export type TreatmentDTO = {
  id: string;
  number: number;
  label: string;
  createdLabel: string;
  documentation: DocumentationDTO | null;
};

export type ImageDTO = {
  id: string;
  url: string;
  name: string;
  classification: string;
  classificationLabel: string;
};

export type CephRowDTO = {
  code: string;
  uiName: string;
  section: string;
  sectionLabel: string;
  normLabel: string;
  unit: string;
  measured: number | null;
  uncertain: boolean;
  deviation: string;
  meaning: string;
  level: Severity | null;
  z: number | null;
};

export type ConclusionDTO = {
  key: string;
  label: string;
  value: string;
  engineValue: string;
  isProblem: boolean;
  manual: boolean;
  level: Severity | null;
  options: string[];
};

export type ComplaintDTO = { id: string; label: string; scope: "institucional" | "pessoal" };

export type PlanMessage = { role: "assistant" | "clinician"; text: string };

export type PlanDTO = {
  unlocked: boolean;
  missing: string[];
  problems: PlanProblem[];
  draft: string;
  confirmedAt: string | null;
  confirmedText: string;
  order: string[];
  messages: PlanMessage[];
  walk: number;
  review: CaseReview;
};

export type CephDTO = {
  rows: CephRowDTO[];
  conclusions: ConclusionDTO[];
  cervicalStage: string;
  growthDirection: string;
  growthSuggestion: string | null;
  factors: CephFactorDef[];
};

export type WorkspaceDTO = {
  patient: PatientDTO;
  treatment: { id: string; number: number; label: string; createdLabel: string };
  documentations: DocumentationDTO[];
  activeId: string;
  images: ImageDTO[];
  answers: Record<string, AnswerValue>;
  progress: Record<number, "pending" | "draft" | "complete">;
  ceph: CephDTO;
  plan: PlanDTO;
  complaints: ComplaintDTO[];
};
