export type ProfileState = "determinado" | "tendencia" | "nao_determinado";

export type ProfileField = {
  estado: ProfileState;
  leitura: string;
};

export type ProfileRelation = ProfileField & {
  diferencaMm: number | null;
};

export type ProfileIncisor = ProfileField & {
  suporteDoLabio: string;
};

export type ProfileReading = {
  referencia: "SnLVV";
  sagital: ProfileField;
  vertical: ProfileField;
  maxila: ProfileField;
  mandibula: ProfileField;
  incisivoSuperior: ProfileIncisor;
  incisivoInferior: ProfileIncisor;
  labioSuperior: ProfileField;
  labioInferior: ProfileField;
  pogonio: ProfileField;
  relacaoLabios: ProfileRelation;
  relacaoLabioPogonio: ProfileRelation;
  perfilTegumentar: ProfileField;
};

export type ProfileInput = {
  conclusions: { key: string; value: string }[];
  rows: { code: string; measured: number | null; uncertain: boolean }[];
};

const MISSING = "Medida não preenchida.";

function round1(value: number) {
  return Math.round(value * 10) / 10;
}

function ptMm(value: number) {
  return round1(Math.abs(value)).toFixed(1).replace(".", ",");
}

function readingOf(input: ProfileInput, key: string, code: string): ProfileField {
  const conclusion = input.conclusions.find((row) => row.key === key);
  const measure = input.rows.find((row) => row.code === code);
  const value = conclusion?.value?.trim() ?? "";
  if (!value) return { estado: "nao_determinado", leitura: MISSING };
  if (measure?.uncertain) return { estado: "tendencia", leitura: `Medida incerta. ${value}` };
  return { estado: "determinado", leitura: value };
}

function relation(left: number | null | undefined, right: number | null | undefined, sentence: (diff: number) => string): ProfileRelation {
  if (left == null || right == null || !Number.isFinite(left) || !Number.isFinite(right)) {
    return { estado: "nao_determinado", diferencaMm: null, leitura: "Falta uma das medidas na SnLVV." };
  }
  const diff = round1(left - right);
  return { estado: "determinado", diferencaMm: diff, leitura: sentence(diff) };
}

function lipSentence(diff: number, ahead: string, behind: string, same: string) {
  if (diff > 0.05) return `O ${ahead} está ${ptMm(diff)} mm mais anterior que o ${behind} na linha SnLVV. É posição relativa, não a norma de cada estrutura.`;
  if (diff < -0.05) return `O ${ahead} está ${ptMm(diff)} mm mais posterior que o ${behind} na linha SnLVV. É posição relativa, não a norma de cada estrutura.`;
  return same;
}

function support(lip: ProfileField, name: string, measure: string) {
  if (lip.estado === "nao_determinado") {
    return `A inclinação pode mudar o suporte do ${name}, mas ${measure} não está preenchido, então a posição do lábio não está determinada.`;
  }
  return `A inclinação pode mudar o suporte do ${name}. A posição do lábio é a leitura de ${measure}, não a do incisivo.`;
}

export function profileReading(input: ProfileInput): ProfileReading {
  const measured = (code: string) => input.rows.find((row) => row.code === code)?.measured ?? null;
  const labioSuperior = readingOf(input, "lab_sup", "LABSUP");
  const labioInferior = readingOf(input, "lab_inf", "LABINF");
  const incisivoSuperior = readingOf(input, "ics_incl", "1NA");
  const incisivoInferior = readingOf(input, "ici_incl", "IMPA");
  return {
    referencia: "SnLVV",
    sagital: readingOf(input, "sagittal", "ANB"),
    vertical: readingOf(input, "vertical", "FMA"),
    maxila: readingOf(input, "maxilla_ap", "NPERPA"),
    mandibula: {
      estado: "nao_determinado",
      leitura: "Não há medida isolada da mandíbula. O ANB não diz se a discrepância é da maxila, da mandíbula ou das duas.",
    },
    incisivoSuperior: { ...incisivoSuperior, suporteDoLabio: support(labioSuperior, "lábio superior", "LabSup–SnLVV") },
    incisivoInferior: { ...incisivoInferior, suporteDoLabio: support(labioInferior, "lábio inferior", "LabInf–SnLVV") },
    labioSuperior,
    labioInferior,
    pogonio: readingOf(input, "pogonion", "PG"),
    relacaoLabios: relation(measured("LABINF"), measured("LABSUP"), (diff) =>
      lipSentence(diff, "lábio inferior", "lábio superior", "Os dois lábios estão na mesma posição anteroposterior na linha SnLVV."),
    ),
    relacaoLabioPogonio: relation(measured("LABINF"), measured("PG"), (diff) =>
      lipSentence(
        diff,
        "lábio inferior",
        "pogônio",
        "O lábio inferior e o pogônio estão na mesma posição anteroposterior na linha SnLVV. Isso não classifica o mento.",
      ),
    ),
    perfilTegumentar: {
      estado: "nao_determinado",
      leitura: "Não determinado. A classe esquelética e a posição de cada estrutura na SnLVV não fecham perfil convexo, reto ou côncavo.",
    },
  };
}
