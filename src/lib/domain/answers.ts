import { stageTitle } from "./catalog";
import type { AnswerValue, DetailSpec, DetailValue, DetailWhen, QuestionDef, ShowIf, VisibilityRule, Yn } from "./questions";
import { angleSummary, optionLabel } from "./questions";
import { meaningIncludes } from "./text";

export type AnswerContext = {
  answers: Record<string, AnswerValue | undefined>;
  cephMeanings: Record<string, string>;
  visibilityRules?: VisibilityRule[];
};

function asList(value: DetailValue | undefined) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  if (typeof value === "string") return value ? [value] : [];
  return [];
}

function asRecord(value: DetailValue | undefined) {
  if (!value || typeof value === "string" || Array.isArray(value)) return {};
  return value;
}

export function detailWhenMatches(when: DetailWhen | undefined, question: QuestionDef, answer: AnswerValue | undefined) {
  if (!when) return question.kind !== "yesno" || answer?.yn === "SIM";
  if ("yn" in when) return answer?.yn === when.yn;
  if ("choiceIn" in when) return Boolean(answer?.choice && when.choiceIn.includes(answer.choice));
  const selected = asList(answer?.details?.[when.chipIncludes.detailId]);
  return selected.includes(when.chipIncludes.optionId);
}

export function visibleDetails(question: QuestionDef, answer: AnswerValue | undefined) {
  return (question.details ?? []).filter((detail) => detail.type === "note" || detailWhenMatches(detail.when, question, answer));
}

function showIfMatches(showIf: ShowIf, ctx: AnswerContext) {
  if (showIf.yn) {
    const answer = ctx.answers[showIf.yn.questionId];
    if (answer?.yn !== showIf.yn.equals) return false;
  }
  if (showIf.choiceIn) {
    const answer = ctx.answers[showIf.choiceIn.questionId];
    if (!answer?.choice || !showIf.choiceIn.values.includes(answer.choice)) return false;
  }
  if (showIf.cephMeaningIncludes) {
    const meaning = ctx.cephMeanings[showIf.cephMeaningIncludes.code] ?? "";
    if (!meaningIncludes(meaning, showIf.cephMeaningIncludes.text)) return false;
  }
  if (showIf.cephMeaningExcludes) {
    const meaning = ctx.cephMeanings[showIf.cephMeaningExcludes.code] ?? "";
    if (meaningIncludes(meaning, showIf.cephMeaningExcludes.text)) return false;
  }
  return true;
}

function hiddenByRule(questionId: string, ctx: AnswerContext) {
  for (const rule of ctx.visibilityRules ?? []) {
    if (rule.questionId !== questionId) continue;
    const ceph = rule.hideWhen.cephMeaningIncludes;
    const yn = rule.hideWhen.answerYn;
    const cephOk = ceph ? meaningIncludes(ctx.cephMeanings[ceph.code] ?? "", ceph.text) : true;
    const ynOk = yn ? ctx.answers[yn.questionId]?.yn === yn.equals : true;
    if (cephOk && ynOk && (ceph || yn)) return true;
  }
  return false;
}

export function isQuestionVisible(question: QuestionDef, ctx: AnswerContext) {
  if (hiddenByRule(question.id, ctx)) return false;
  if (question.showIf && !showIfMatches(question.showIf, ctx)) return false;
  return true;
}

function interactiveDetails(details: DetailSpec[]) {
  return details.filter((detail) => detail.type !== "note");
}

export function questionErrors(question: QuestionDef, answer: AnswerValue | undefined) {
  const errors: string[] = [];
  if (question.kind === "yesno") {
    if (!answer?.yn) return ["Responda NÃO ou SIM."];
    if (answer.yn === "NAO") return [];
    if (question.id === "queixa_principal" && asList(answer.details?.queixas).length === 0) {
      return ["Selecione ou escreva uma queixa."];
    }
  } else if (question.kind === "choice") {
    if (!answer?.choice) return ["Selecione uma opção."];
  } else if (question.kind === "selects") {
    const missing = (question.selects ?? []).filter((item) => !answer?.selects?.[item.id]);
    if (missing.length) return ["Preencha os quatro lados."];
  }

  for (const detail of interactiveDetails(visibleDetails(question, answer))) {
    const value = answer?.details?.[detail.id];
    if (detail.type === "chips" && asList(value).length === 0 && detail.options.length > 0) {
      errors.push(detail.label ? `Selecione ${detail.label.toLowerCase()}.` : "Selecione ao menos um detalhe.");
    }
    if (detail.type === "select" && !value) errors.push(detail.label ? `Informe ${detail.label.toLowerCase()}.` : "Selecione o detalhe.");
    if (detail.type === "selects") {
      const source = asRecord(value);
      if (detail.items.some((item) => !source[item.id])) errors.push("Preencha os selects desta pergunta.");
    }
    if (detail.type === "number" && (typeof value !== "string" || value.trim() === "")) errors.push(detail.label ? `Informe ${detail.label.toLowerCase()}.` : "Informe o valor.");
    if (detail.type === "text") {
      const onlyText = interactiveDetails(visibleDetails(question, answer)).every((item) => item.type === "text");
      const forced = detail.when && "chipIncludes" in detail.when;
      if ((onlyText || forced) && (typeof value !== "string" || !value.trim()) && question.id !== "assimetria_frontal") {
        errors.push("Descreva o achado.");
      }
    }
  }
  return errors;
}

function labelsFrom(question: QuestionDef, answer: AnswerValue | undefined) {
  const labels: string[] = [];
  const codes: string[] = [`q:${question.id}`];
  if (question.kind === "choice" && answer?.choice) {
    labels.push(optionLabel(question.options, answer.choice));
    codes.push(`q:${question.id}:${answer.choice}`);
  }
  if (question.kind === "selects") {
    const summary = angleSummary(answer?.selects);
    if (summary) labels.push(summary);
    for (const item of question.selects ?? []) {
      const selected = answer?.selects?.[item.id];
      if (!selected) continue;
      labels.push(`${item.label}: ${optionLabel(item.options, selected)}`);
      codes.push(`q:${question.id}:${selected}`);
    }
  }
  for (const detail of visibleDetails(question, answer)) {
    if (detail.type === "note") continue;
    const value = answer?.details?.[detail.id];
    if (detail.type === "chips") {
      for (const id of asList(value)) {
        labels.push(optionLabel(detail.options, id));
        codes.push(`q:${question.id}:${id}`);
      }
    } else if (detail.type === "select" && typeof value === "string" && value) {
      labels.push(optionLabel(detail.options, value));
      codes.push(`q:${question.id}:${value}`);
    } else if (detail.type === "selects") {
      const map = asRecord(value);
      for (const item of detail.items) {
        if (!map[item.id]) continue;
        labels.push(`${item.label}: ${optionLabel(item.options, map[item.id])}`);
        codes.push(`q:${question.id}:${map[item.id]}`);
      }
    } else if ((detail.type === "text" || detail.type === "number") && typeof value === "string" && value.trim()) {
      labels.push(value.trim());
    }
  }
  return { labels, codes: [...new Set(codes)] };
}

export function answerReading(question: QuestionDef, answer: AnswerValue | undefined) {
  if (!answer) return "";
  if (question.kind === "yesno" && answer.yn === "NAO") return question.ynLabels?.nao ?? "Não";
  const finding = labelsFrom(question, answer).labels.filter(Boolean).join(" · ");
  if (question.kind === "yesno" && answer.yn === "SIM") return finding || "Sim, sem detalhe";
  return finding;
}

export function isProblemAnswer(question: QuestionDef, answer: AnswerValue | undefined) {
  if (!answer) return false;
  const policy = question.problem;
  if (policy.type === "never") return false;
  if (policy.type === "sim") return answer.yn === "SIM";
  if (policy.type === "choice-not") return Boolean(answer.choice && answer.choice !== policy.value);
  if (policy.type === "choice-in") return Boolean(answer.choice && policy.values.includes(answer.choice));
  if (policy.type === "selects-not") {
    const values = Object.values(answer.selects ?? {});
    return values.some((value) => value && value !== policy.value);
  }
  return false;
}

export function problemFromQuestion(question: QuestionDef, answer: AnswerValue | undefined) {
  if (!isProblemAnswer(question, answer)) return null;
  const { labels, codes } = labelsFrom(question, answer);
  const finding = labels.filter(Boolean).join(" · ");
  return {
    id: `q:${question.id}`,
    stage: question.stage,
    title: finding || stageTitle(question.stage),
    detail: finding ? "" : "Marcado, sem o detalhe",
    codes,
    priority: 40,
  };
}

export function readDetailSelects(answer: AnswerValue | undefined, detailId: string) {
  return asRecord(answer?.details?.[detailId]);
}

export function stageErrorMessages(stage: number, ctx: AnswerContext, questions: QuestionDef[]) {
  const messages: string[] = [];
  for (const question of questions) {
    if (question.stage !== stage || !isQuestionVisible(question, ctx)) continue;
    const errors = questionErrors(question, ctx.answers[question.id]);
    if (errors.length) messages.push(`${question.prompt}: ${errors[0]}`);
  }
  return messages;
}

export function ynOf(answer: AnswerValue | undefined): Yn | undefined {
  return answer?.yn;
}
