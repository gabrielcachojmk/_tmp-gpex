export const PHASES = [
  { id: "PRE", label: "Pré-tratamento" },
  { id: "DURING", label: "Tratamento ativo" },
  { id: "POST", label: "Final do tratamento" },
  { id: "RETENTION", label: "Contenção" },
] as const;

export type PhaseId = (typeof PHASES)[number]["id"];

export function phaseLabel(id: string) {
  return PHASES.find((item) => item.id === id)?.label ?? id;
}

export const IMAGE_CLASSES = [
  { id: "UNCLASSIFIED", label: "Sem classificar" },
  { id: "LATERAL_XRAY", label: "Telerradiografia lateral" },
  { id: "FRONTAL_XRAY", label: "Telerradiografia frontal" },
  { id: "PANORAMIC", label: "Panorâmica" },
  { id: "FRONT_PHOTO", label: "Foto frontal" },
  { id: "PROFILE_PHOTO", label: "Foto de perfil" },
  { id: "INTRAORAL", label: "Intraoral" },
] as const;

export type ImageClassId = (typeof IMAGE_CLASSES)[number]["id"];

export function imageClassLabel(id: string) {
  return IMAGE_CLASSES.find((item) => item.id === id)?.label ?? id;
}

export const STAGES = [
  { id: 0, title: "Queixa principal" },
  { id: 1, title: "Análise Cefalométrica" },
  { id: 2, title: "Análise Funcional" },
  { id: 3, title: "Imagens Radiográficas" },
  { id: 4, title: "Dentes e Oclusão" },
  { id: 5, title: "Análise de Modelos" },
  { id: 6, title: "Face" },
  { id: 7, title: "Estética do Sorriso" },
] as const;

export function stageTitle(id: number) {
  return STAGES.find((item) => item.id === id)?.title ?? `Etapa ${id}`;
}

export const GROWTH_OPTIONS = [
  { id: "horizontal", label: "Horizontal favorável" },
  { id: "equilibrado", label: "Equilibrado" },
  { id: "vertical", label: "Vertical desfavorável" },
  { id: "muito_desfavoravel", label: "Muito desfavorável" },
] as const;

export const CERVICAL_OPTIONS = ["CS1", "CS2", "CS3", "CS4", "CS5", "CS6"] as const;

export const ANGLE_OPTIONS = [
  { id: "I", label: "Classe I" },
  { id: "II", label: "Classe II" },
  { id: "II_half", label: "Classe II ½ cúspide" },
  { id: "III", label: "Classe III" },
  { id: "III_half", label: "Classe III ½ cúspide" },
] as const;

export const THIRD_MOLAR_OPTIONS = [
  { id: "formacao", label: "Em formação" },
  { id: "ausente", label: "Ausente" },
  { id: "impactado", label: "Impactado" },
  { id: "parcial", label: "Erupção parcial e bloqueada" },
  { id: "risco", label: "Atenção – risco para o segundo molar" },
] as const;
