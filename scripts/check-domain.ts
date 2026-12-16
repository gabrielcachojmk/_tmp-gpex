import assert from "node:assert/strict";
import { questionErrors } from "../src/lib/domain/answers";
import { CEPH_FACTORS, deviationSymbol, interpretMeasure } from "../src/lib/domain/ceph";
import { buildProblems } from "../src/lib/domain/problems";
import { angleSummary, questionById } from "../src/lib/domain/questions";
import { profileReading } from "../src/lib/domain/profile";
import { meaningIncludes } from "../src/lib/domain/text";

const fma = CEPH_FACTORS.find((item) => item.code === "FMA")!;
const anb = CEPH_FACTORS.find((item) => item.code === "ANB")!;
const labsup = CEPH_FACTORS.find((item) => item.code === "LABSUP")!;
const goniaco = CEPH_FACTORS.find((item) => item.code === "GONIACO")!;

const fmaNorm = interpretMeasure(fma, 25)!;
assert.equal(fmaNorm.z, 0);
assert.equal(fmaNorm.deviation, "–");
assert.equal(fmaNorm.meaning, "Mesofacial");
assert.equal(fmaNorm.problem, false);

assert.equal(interpretMeasure(fma, 28)!.deviation, "+");
assert.equal(interpretMeasure(fma, 31)!.deviation, "++");
assert.equal(interpretMeasure(fma, 34)!.meaning, "Padrão vertical severo");
assert.equal(deviationSymbol(interpretMeasure(fma, 22)!.z), "−");

const anbClassI = interpretMeasure(anb, 2)!;
assert.equal(anbClassI.meaning, "Classe I esquelética");
assert.equal(anbClassI.problem, false);
assert.equal(interpretMeasure(anb, 3.5)!.meaning, "Classe II esquelética leve");
assert.equal(interpretMeasure(anb, 8)!.meaning, "Classe II esquelética severa");

assert.equal(labsup.sd, 2);
assert.equal(interpretMeasure(labsup, 4)!.level, "mild");
assert.equal(interpretMeasure(labsup, 4)!.meaning, "Protrusão leve");
assert.notEqual(interpretMeasure(labsup, 4)!.level, "moderate");

const built = buildProblems({
  factors: CEPH_FACTORS,
  measured: { FMA: 25, ANB: 2, GONIACO: 140, LABSUP: 2 },
  answers: {
    queixa_principal: { yn: "NAO" },
    overjet: { yn: "NAO" },
    relacao_ap: { selects: { molar_d: "II", canino_d: "I", canino_e: "I", molar_e: "I" } },
  },
});

assert.equal(built.engine.byKey.gonial?.value, "Aberto severo");
assert.ok(built.problems.some((problem) => problem.id === "ceph:gonial"));
assert.equal(built.problems.some((problem) => problem.id === "ceph:vertical"), false);
assert.equal(built.problems.some((problem) => problem.id === "q:overjet"), false);
assert.equal(questionErrors(questionById("overjet")!, { yn: "NAO" }).length, 0);
assert.equal(angleSummary({ molar_d: "II", canino_d: "II", canino_e: "I", molar_e: "I" }), "Classe II subdivisão");
assert.ok(built.problems.some((problem) => problem.detail.includes("Classe II subdivisão") || problem.codes.includes("q:relacao_ap:II")));

const hiddenProtocol = buildProblems({
  factors: CEPH_FACTORS,
  measured: { ANB: 2, FMA: 25 },
  answers: { relacao_ap: { selects: { molar_d: "III", canino_d: "III", canino_e: "III", molar_e: "III" } } },
  protocols: [
    {
      id: "p1",
      title: "Conduta de Classe III",
      objective: "Exemplo",
      alternatives: ["Não usar este texto como prescrição"],
      limits: "",
      contraindications: "",
      linkedFindings: ["q:relacao_ap", "q:relacao_ap:III"],
      hideIfCephMeaningIncludes: [{ code: "ANB", text: "Classe I" }],
    },
  ],
});
const angle = hiddenProtocol.problems.find((problem) => problem.id === "q:relacao_ap");
assert.ok(angle);
assert.equal(angle!.protocols.length, 0);

const shown = buildProblems({
  factors: CEPH_FACTORS,
  measured: { ANB: 8, FMA: 25 },
  answers: { relacao_ap: { selects: { molar_d: "III", canino_d: "III", canino_e: "III", molar_e: "III" } } },
  protocols: [
    {
      id: "p1",
      title: "Conduta de Classe III",
      objective: "Exemplo",
      alternatives: ["Alternativa cadastrada"],
      limits: "",
      contraindications: "",
      linkedFindings: ["q:relacao_ap:III"],
      hideIfCephMeaningIncludes: [{ code: "ANB", text: "Classe I" }],
    },
  ],
});
assert.equal(shown.problems.find((problem) => problem.id === "q:relacao_ap")!.protocols.length, 1);
assert.equal(shown.engine.byKey.sagittal?.problem, true);
assert.equal(meaningIncludes("Classe II esquelética severa", "Classe I"), false);
assert.equal(meaningIncludes("Classe III esquelética leve", "Classe I"), false);
assert.equal(meaningIncludes("Classe I esquelética", "Classe I"), true);

const profile = profileReading({
  conclusions: [
    { key: "sagittal", value: "Classe III esquelética severa" },
    { key: "vertical", value: "Padrão horizontal severo" },
    { key: "maxilla_ap", value: "Equilibrado – Aceitável" },
    { key: "ics_incl", value: "Vestibularização severa" },
    { key: "lab_sup", value: "Equilibrado – Aceitável" },
    { key: "lab_inf", value: "Protrusão severa" },
    { key: "pogonion", value: "Protrusão moderada" },
    { key: "soft_profile", value: "Protrusão severa; Protrusão moderada" },
  ],
  rows: [
    { code: "NPERPA", measured: -0.6, uncertain: true },
    { code: "LABSUP", measured: 3.9, uncertain: false },
    { code: "LABINF", measured: 7.2, uncertain: false },
    { code: "PG", measured: 1.2, uncertain: false },
  ],
});
assert.equal(profile.referencia, "SnLVV");
assert.equal(profile.sagital.estado, "determinado");
assert.equal(profile.sagital.leitura, "Classe III esquelética severa");
assert.equal(profile.maxila.estado, "tendencia");
assert.equal(profile.mandibula.estado, "nao_determinado");
assert.equal(profile.vertical.estado, "determinado");
assert.equal(profile.labioSuperior.leitura, "Equilibrado – Aceitável");
assert.equal(profile.relacaoLabios.diferencaMm, 3.3);
assert.match(profile.relacaoLabios.leitura, /lábio inferior está 3,3 mm mais anterior/);
assert.equal(profile.relacaoLabioPogonio.diferencaMm, 6);
assert.equal(profile.perfilTegumentar.estado, "nao_determinado");
assert.match(profile.perfilTegumentar.leitura, /Não determinado/);
assert.match(profile.incisivoSuperior.suporteDoLabio, /LabSup–SnLVV/);
assert.equal(profileReading({ conclusions: [], rows: [] }).relacaoLabios.estado, "nao_determinado");

console.log("domínio ok");
