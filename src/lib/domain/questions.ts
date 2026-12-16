import { ANGLE_OPTIONS, THIRD_MOLAR_OPTIONS } from "./catalog";

export type Yn = "SIM" | "NAO";
export type Option = { id: string; label: string };

export type DetailWhen =
  | { yn: Yn }
  | { choiceIn: string[] }
  | { chipIncludes: { detailId: string; optionId: string } };

export type DetailSpec =
  | { type: "chips"; id: string; label?: string; options: Option[]; when?: DetailWhen }
  | { type: "select"; id: string; label?: string; options: Option[]; when?: DetailWhen }
  | { type: "selects"; id: string; label?: string; items: { id: string; label: string; options: Option[] }[]; tone?: "lilac"; when?: DetailWhen }
  | { type: "text"; id: string; label?: string; placeholder?: string; when?: DetailWhen }
  | { type: "number"; id: string; label?: string; placeholder?: string; hint?: string; when?: DetailWhen }
  | { type: "note"; text: string };

export type ShowIf = {
  yn?: { questionId: string; equals: Yn };
  choiceIn?: { questionId: string; values: string[] };
  cephMeaningIncludes?: { code: string; text: string };
  cephMeaningExcludes?: { code: string; text: string };
};

export type ProblemPolicy =
  | { type: "sim" }
  | { type: "choice-not"; value: string }
  | { type: "choice-in"; values: string[] }
  | { type: "selects-not"; value: string }
  | { type: "never" };

export type QuestionDef = {
  id: string;
  stage: number;
  prompt: string;
  hint?: string;
  kind: "yesno" | "choice" | "selects";
  options?: Option[];
  selects?: { id: string; label: string; options: Option[] }[];
  layout?: "band";
  ynLabels?: { nao: string; sim: string };
  details?: DetailSpec[];
  showIf?: ShowIf;
  problem: ProblemPolicy;
};

export type DetailValue = string | string[] | Record<string, string>;

export type AnswerValue = {
  yn?: Yn;
  choice?: string;
  selects?: Record<string, string>;
  details?: Record<string, DetailValue>;
};

export type VisibilityRule = {
  questionId: string;
  hideWhen: {
    cephMeaningIncludes?: { code: string; text: string };
    answerYn?: { questionId: string; equals: Yn };
  };
};

const ARCH = [
  { id: "superior", label: "Arco superior" },
  { id: "inferior", label: "Arco inferior" },
  { id: "ambos", label: "Ambos" },
];

function chips(id: string, options: Option[], extra?: Partial<Extract<DetailSpec, { type: "chips" }>>): DetailSpec {
  return { type: "chips", id, options, ...extra };
}

function note(text: string): DetailSpec {
  return { type: "note", text };
}

function yn(id: string, stage: number, prompt: string, details: DetailSpec[] = [], extra: Partial<QuestionDef> = {}): QuestionDef {
  return { id, stage, prompt, kind: "yesno", problem: { type: "sim" }, details, ...extra };
}

export const QUESTIONS: QuestionDef[] = [
  yn("queixa_principal", 0, "O paciente relata alguma QUEIXA PRINCIPAL?", [chips("queixas", [])], {
    ynLabels: { nao: "NÃO - sem queixa específica", sim: "SIM" },
    hint: "A lista institucional ainda pode estar em construção.",
  }),

  yn("vias_aereas", 2, "Há obstrução nas vias aéreas nas radiografias?", [
    chips("opts", [
      { id: "nasal", label: "Obstrução nasal alta" },
      { id: "amigdala", label: "Hipertrofia de amígdala" },
      { id: "adenoide", label: "Hipertrofia de adenóide" },
    ]),
  ]),
  yn("respiracao", 2, "Há alteração do padrão de respiração?", [
    chips("opts", [
      { id: "mista", label: "Respiração bucal mista – preocupante" },
      { id: "forcada", label: "Respiração bucal forçada por obstrução" },
      { id: "sindrome", label: "Síndrome do respirador bucal" },
    ]),
  ]),
  yn("selamento", 2, "Há alteração do selamento labial em repouso?", [
    chips("opts", [
      { id: "sem", label: "Sem selamento passivo" },
      { id: "forcado", label: "Selamento forçado" },
      { id: "separacao", label: "Separação muito grande" },
    ]),
  ]),
  yn("lingua", 2, "Há alteração de posição ou função da língua?", [
    chips("opts", [
      { id: "baixa", label: "Posição baixa em repouso" },
      { id: "fala", label: "Interposição na fala" },
      { id: "degluticao", label: "Interposição na deglutição" },
    ]),
  ]),
  yn("fala", 2, "Há alteração de fala ou acompanhamento fonoaudiológico?", [
    { type: "text", id: "texto", placeholder: "Descreva o achado de fala" },
  ]),
  yn("habitos", 2, "Há hábitos?", [
    chips("opts", [
      { id: "dedos", label: "Sucção de dedos" },
      { id: "chupeta", label: "Chupeta" },
      { id: "outro", label: "Outro" },
    ]),
    { type: "text", id: "outro_texto", placeholder: "Qual hábito?", when: { chipIncludes: { detailId: "opts", optionId: "outro" } } },
  ]),
  yn("sono", 2, "Há sinais no sono infantil?", [
    chips("opts", [
      { id: "bruxismo", label: "Bruxismo" },
      { id: "enurese", label: "Enurese" },
      { id: "ronco", label: "Ronco" },
      { id: "boca", label: "Dorme de boca aberta e baba" },
      { id: "apneia", label: "Apneia" },
    ]),
  ]),
  yn("musculatura", 2, "Há alteração da musculatura perioral?", [
    chips("opts", [
      { id: "baixo", label: "Incompetente – baixo tônus" },
      { id: "muito", label: "Muito incompetente" },
    ]),
  ]),

  yn("mandibula", 3, "Há alteração de estrutura mandibular?", [
    chips("opts", [
      { id: "subclinica", label: "Assimetrias subclínicas" },
      { id: "condilos", label: "Formato dos côndilos" },
      { id: "severa", label: "Assimetria severa" },
      { id: "outros", label: "Outros (descrever)" },
    ]),
    { type: "text", id: "outros_texto", placeholder: "Descreva", when: { chipIncludes: { detailId: "opts", optionId: "outros" } } },
  ]),
  yn("terceiros", 3, "Terceiros molares", [
    {
      type: "selects",
      id: "dentes",
      tone: "lilac",
      items: ["18", "28", "38", "48"].map((tooth) => ({ id: tooth, label: tooth, options: [...THIRD_MOLAR_OPTIONS] })),
    },
  ]),
  yn("formato", 3, "Há alteração de formato ou formação dentária?", [
    chips("opts", [
      { id: "agenesias", label: "Agenesias" },
      { id: "supranumerarios", label: "Supranumerários" },
      { id: "conoides", label: "Conóides" },
      { id: "retidos", label: "Retidos-impactados" },
      { id: "micro", label: "Microdontia" },
      { id: "macro", label: "Macrodontia" },
      { id: "fusoes", label: "Fusões-geminações" },
      { id: "outros", label: "Outros" },
    ]),
    { type: "text", id: "outros_texto", placeholder: "Descreva", when: { chipIncludes: { detailId: "opts", optionId: "outros" } } },
  ]),
  yn("erupcao_mista", 3, "Há alteração de erupção na dentição mista?", [
    chips("opts", [
      { id: "caninos", label: "Caninos desviados" },
      { id: "nao_reabsorve", label: "Permanente não reabsorvendo decíduo" },
      { id: "molar", label: "1º molar impactado na distal do decíduo" },
      { id: "anquilosados", label: "Decíduos anquilosados" },
      { id: "atipica", label: "Erupção atípica" },
      { id: "transposicao", label: "Transposição" },
      { id: "outros", label: "Outros" },
    ]),
  ]),
  yn("raizes", 3, "Há alteração de raízes?", [
    chips("opts", [
      { id: "reabsorcoes", label: "Reabsorções" },
      { id: "anquiloses", label: "Anquiloses" },
      { id: "estrangulamentos", label: "Estrangulamentos" },
      { id: "outros", label: "Outros" },
    ]),
  ]),
  yn("criticos", 3, "Há achados críticos?", [
    chips("opts", [
      { id: "endo", label: "Endodontia" },
      { id: "perio", label: "Periodontia" },
      { id: "caries", label: "Cáries, infiltrações e fraturas" },
      { id: "outros", label: "Outros" },
    ]),
  ]),
  yn("outros_rx", 3, "Outros achados radiográficos?", [
    { type: "text", id: "texto", placeholder: "Descreva os outros achados" },
  ]),

  {
    id: "relacao_ap",
    stage: 4,
    prompt: "Relação anteroposterior",
    kind: "selects",
    layout: "band",
    problem: { type: "selects-not", value: "I" },
    selects: [
      { id: "molar_d", label: "Molar direito", options: [...ANGLE_OPTIONS] },
      { id: "canino_d", label: "Canino direito", options: [...ANGLE_OPTIONS] },
      { id: "canino_e", label: "Canino esquerdo", options: [...ANGLE_OPTIONS] },
      { id: "molar_e", label: "Molar esquerdo", options: [...ANGLE_OPTIONS] },
    ],
  },
  yn("overjet", 4, "Há alteração de overjet?", [
    chips("opts", [
      { id: "aumentado", label: "Aumentado" },
      { id: "reduzido", label: "Reduzido-insuficiente" },
      { id: "topo", label: "Topo a topo" },
      { id: "negativo", label: "Negativo – mordida cruzada anterior" },
    ]),
  ]),
  yn("sobremordida", 4, "Há alteração de sobremordida?", [
    chips("opts", [
      { id: "aumentada", label: "Aumentada" },
      { id: "reduzida", label: "Reduzida-insuficiente" },
      { id: "topo", label: "Topo a topo" },
      { id: "aberta", label: "Mordida aberta anterior" },
    ]),
  ]),
  yn("cruzada_posterior", 4, "Há mordida cruzada posterior de segmento?", [
    chips("segmento", [
      { id: "dir", label: "Unilateral direita" },
      { id: "esq", label: "Unilateral esquerda" },
      { id: "bilateral", label: "Bilateral" },
    ], { label: "Segmento" }),
    chips("tipo", [
      { id: "cruzada", label: "Mordida cruzada" },
      { id: "tesoura", label: "Mordida em tesoura" },
    ], { label: "Tipo" }),
  ]),
  yn("cruzada_unitaria", 4, "Há mordida cruzada unitária ou em grupo?", [
    chips("opts", [
      { id: "unitaria", label: "Unitária" },
      { id: "grupo", label: "Grupo" },
    ]),
  ]),
  yn("linhas_medias", 4, "Há desvio de linhas médias?", [
    chips("opts", [
      { id: "sup_dir", label: "Superior para a direita" },
      { id: "sup_esq", label: "Superior para a esquerda" },
      { id: "inf_dir", label: "Inferior para a direita" },
      { id: "inf_esq", label: "Inferior para a esquerda" },
    ]),
  ]),

  yn("dimensao_arco", 5, "Há alteração de dimensão ou formato de arco?", [chips("opts", ARCH)]),
  yn("assimetria_transversal", 5, "Há assimetria transversal intra-arco?", [chips("opts", ARCH)]),
  yn("assimetria_ap", 5, "Há assimetria anteroposterior de caninos ou molares?", [chips("opts", ARCH)]),
  yn("spee", 5, "Curva de Spee acentuada?", [
    { type: "select", id: "magnitude", label: "Magnitude", options: [
      { id: "leve", label: "Leve" },
      { id: "moderada", label: "Moderada" },
      { id: "acentuada", label: "Acentuada" },
    ] },
  ]),
  {
    id: "bolton",
    stage: 5,
    prompt: "Discrepância de Bolton",
    kind: "choice",
    problem: { type: "choice-in", values: ["sim"] },
    options: [
      { id: "nao", label: "Não" },
      { id: "sim", label: "Sim" },
      { id: "confirmar", label: "A confirmar" },
    ],
  },
  yn("apinhamento", 5, "Há apinhamento?", [note("Falta de espaço para dentes retidos conta como apinhamento.")]),
  yn("diastemas", 5, "Há diastemas?", [note("Não registre espaço de agenesia se o plano não for fechá-lo.")]),
  yn("diastema_linha_media", 5, "Há diastema atípico de linha média?"),
  yn("discrepancia_modelos", 5, "Há discrepância de modelos?", [
    chips("arcos", ARCH),
    { type: "number", id: "mm", label: "Milímetros", placeholder: "0", hint: "Apinhamento negativo. Diastema positivo." },
  ]),
  yn("encaixe", 5, "Há alteração no encaixe da oclusão?", [
    chips("opts", [
      { id: "dupla", label: "Mordida dupla MIH/RC" },
      { id: "prematuro", label: "Desvio por contato prematuro" },
      { id: "outro", label: "Outro" },
    ]),
  ]),
  yn("anomalias_modelo", 5, "Há anomalias de forma ou tamanho?", [
    chips("opts", [
      { id: "conoides", label: "Conóides" },
      { id: "micro", label: "Microdontia" },
      { id: "macro", label: "Macrodontia" },
      { id: "outro", label: "Outro" },
    ]),
  ]),

  yn("assimetria_frontal", 6, "Há assimetria frontal que justifique tratamento?", [
    { type: "text", id: "texto", placeholder: "Descreva, se quiser detalhar" },
  ]),
  yn("comissuras", 6, "Há desnível de comissuras?", [
    chips("lado", [
      { id: "direita", label: "Comissura direita mais alta" },
      { id: "esquerda", label: "Comissura esquerda mais alta" },
    ], { label: "Lado" }),
    chips("causa", [
      { id: "cant", label: "Acompanha cant" },
      { id: "moles", label: "Só tecidos moles" },
      { id: "indefinida", label: "Ainda não definida" },
    ], { label: "Causa" }),
  ]),

  {
    id: "exposicao_repouso",
    stage: 7,
    prompt: "Exposição vertical dos incisivos superiores em repouso",
    kind: "choice",
    problem: { type: "choice-not", value: "adequada" },
    options: [
      { id: "reduzida", label: "Reduzida" },
      { id: "adequada", label: "Adequada" },
      { id: "aumentada", label: "Aumentada" },
    ],
  },
  {
    id: "linha_sorriso",
    stage: 7,
    prompt: "Linha do sorriso",
    kind: "choice",
    problem: { type: "choice-in", values: ["alta"] },
    options: [
      { id: "baixa", label: "Baixa" },
      { id: "media", label: "Média" },
      { id: "alta", label: "Alta" },
    ],
    details: [
      chips("causa", [
        { id: "gengival", label: "Hipertrofia gengival" },
        { id: "extruidos", label: "Dentes extruídos" },
        { id: "labio", label: "Lábio curto" },
        { id: "excesso", label: "Excesso vertical da maxila" },
      ], { label: "Causa aparente", when: { choiceIn: ["alta"] } }),
    ],
  },
  {
    id: "curva_sorriso",
    stage: 7,
    prompt: "Curva do sorriso",
    kind: "choice",
    problem: { type: "choice-in", values: ["reta", "invertida"] },
    options: [
      { id: "consoante", label: "Consoante" },
      { id: "reta", label: "Reta/plana" },
      { id: "invertida", label: "Invertida" },
    ],
    details: [
      { type: "text", id: "causa", label: "Causa", placeholder: "Causa aparente", when: { choiceIn: ["reta", "invertida"] } },
    ],
  },
  yn("corredor", 7, "Há alteração do corredor bucal?", [
    chips("opts", [
      { id: "aumentado", label: "Aumentado" },
      { id: "reduzido", label: "Reduzido" },
    ]),
    { type: "text", id: "causa", label: "Causa", placeholder: "Causa desta variante" },
  ]),
  yn("cant", 7, "Há cant do sorriso?", [
    chips("causa", [
      { id: "maxilar", label: "Maxilar" },
      { id: "dentoalveolar", label: "Dentoalveolar" },
      { id: "mandibular", label: "Mandibular" },
    ], { label: "Causa" }),
  ]),
  yn("assimetria_sorriso", 7, "Há assimetria do sorriso entre os lados?", [
    chips("lado", [
      { id: "direita", label: "Direita" },
      { id: "esquerda", label: "Esquerda" },
    ]),
  ]),
];

export function questionsForStage(stage: number) {
  return QUESTIONS.filter((question) => question.stage === stage);
}

export function questionById(id: string) {
  return QUESTIONS.find((question) => question.id === id);
}

export function angleFamily(id: string | undefined) {
  if (id === "I") return "I";
  if (id === "II" || id === "II_half") return "II";
  if (id === "III" || id === "III_half") return "III";
  return null;
}

export function angleSummary(selects: Record<string, string> | undefined) {
  if (!selects) return null;
  const right = [selects.molar_d, selects.canino_d].map(angleFamily);
  const left = [selects.canino_e, selects.molar_e].map(angleFamily);
  if (right.some((item) => !item) || left.some((item) => !item)) return null;
  const side = (pair: (string | null)[]) => (pair[0] === pair[1] ? pair[0] : "mix");
  const r = side(right);
  const l = side(left);
  if (r === "mix" || l === "mix" || !r || !l) return "Subdivisão (lados diferentes)";
  if (r === l && r === "I") return "Classe I";
  if (r === l && r === "II") return "Classe II";
  if (r === l && r === "III") return "Classe III";
  if ((r === "II" && l === "I") || (r === "I" && l === "II")) return "Classe II subdivisão";
  if ((r === "III" && l === "I") || (r === "I" && l === "III")) return "Classe III subdivisão";
  return "Subdivisão (lados diferentes)";
}

export function optionLabel(options: Option[] | undefined, id: string | undefined) {
  if (!id) return "";
  return options?.find((option) => option.id === id)?.label ?? id;
}
