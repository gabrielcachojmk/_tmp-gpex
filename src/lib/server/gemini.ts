import { parseDecimal } from "../domain/format";
import { HttpError } from "./http";
import { renderPrompt } from "./prompts";

const CODES = ["FMA", "ANB", "1NA", "IMPA", "LABSUP", "LABINF", "PG", "POEF", "GBLVV", "GONIACO", "NPERPA"] as const;

export type ExtractedMeasure = { value: number | null; uncertain: boolean };

type PromptPart = { text: string } | { inlineData: { mimeType: string; data: string } };

function modelName() {
  if (process.env.OPENROUTER_API_KEY) return process.env.OPENROUTER_MODEL || "google/gemini-2.5-flash-lite";
  return process.env.GEMINI_MODEL || "gemini-2.5-flash-lite";
}

function requireKey(message: string) {
  if (!process.env.OPENROUTER_API_KEY && !process.env.GEMINI_API_KEY) throw new HttpError(503, message);
}

function parseModelJson(text: string) {
  const cleaned = text.trim().replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```$/, "").trim();
  return JSON.parse(cleaned) as unknown;
}

function replyText(content: unknown) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content.map((part) => (part && typeof part === "object" && "text" in part ? String(part.text ?? "") : "")).join("");
}

async function openRouter(parts: PromptPart[], temperature: number, json: boolean, maxTokens = 1800) {
  const content = parts.map((part) =>
    "text" in part
      ? { type: "text", text: part.text }
      : { type: "image_url", image_url: { url: `data:${part.inlineData.mimeType};base64,${part.inlineData.data}` } },
  );
  const body: Record<string, unknown> = {
    model: modelName(),
    temperature,
    messages: [{ role: "user", content }],
    max_tokens: maxTokens,
  };
  if (json) body.response_format = { type: "json_object" };
  const send = (payload: Record<string, unknown>) =>
    fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      },
      body: JSON.stringify(payload),
    });
  let response = await send(body);
  if (!response.ok && json) {
    delete body.response_format;
    response = await send(body);
  }
  if (!response.ok) {
    const detail = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
    const reason = detail?.error?.message?.replace(/sk-or-[a-z0-9-]+/gi, "").slice(0, 180);
    throw new HttpError(502, reason ? `A OpenRouter recusou o pedido: ${reason}` : "Não consegui concluir a leitura agora.");
  }
  const data = (await response.json()) as { choices?: { message?: { content?: unknown } }[] };
  return replyText(data.choices?.[0]?.message?.content);
}

async function generate(parts: PromptPart[], temperature: number, json: boolean, maxTokens = 1800) {
  if (process.env.OPENROUTER_API_KEY) return openRouter(parts, temperature, json, maxTokens);
  const key = process.env.GEMINI_API_KEY!;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName()}:generateContent?key=${key}`;
  const generationConfig: Record<string, unknown> = {
    temperature,
    maxOutputTokens: Math.max(maxTokens, 2048),
    thinkingConfig: { thinkingBudget: 0 },
  };
  if (json) generationConfig.responseMimeType = "application/json";
  let response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig }),
  });
  if (!response.ok) {
    delete generationConfig.thinkingConfig;
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig }),
    });
  }
  if (!response.ok) throw new HttpError(502, "Não consegui concluir a leitura agora.");
  const data = (await response.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  return data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
}

function asNumber(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") return parseDecimal(value);
  return null;
}

export async function extractMeasures(bytes: Buffer, mime: string) {
  requireKey("A leitura automática não está configurada neste servidor. Preencha as medidas à mão.");
  const text = await generate(
    [
      {
        text: renderPrompt("extrairCefalometria"),
      },
      { inlineData: { mimeType: mime, data: bytes.toString("base64") } },
    ],
    0,
    true,
  );
  let parsed: unknown = {};
  try {
    parsed = parseModelJson(text);
  } catch {
    throw new HttpError(502, "Não consegui ler as medidas dessa imagem.");
  }
  const source = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  const measures: Record<string, ExtractedMeasure> = {};
  for (const code of CODES) {
    const raw = source[code];
    const value = raw && typeof raw === "object" ? asNumber((raw as { value?: unknown }).value) : asNumber(raw);
    const uncertain = Boolean(raw && typeof raw === "object" && (raw as { uncertain?: boolean }).uncertain);
    if (value == null || Math.abs(value) > 400) {
      measures[code] = { value: null, uncertain: false };
    } else {
      measures[code] = { value, uncertain: uncertain || false };
    }
  }
  return measures;
}

export async function draftPlanText(context: unknown, history: { role: "assistant" | "clinician"; text: string }[] = [], etapa = "") {
  requireKey("A redação automática não está configurada neste servidor.");
  const prior = history
    .slice(-16)
    .map((message) => `${message.role === "clinician" ? "Ortodontista" : "Proposta"}: ${message.text}`)
    .join("\n\n");
  const text = await generate(
    [
      {
        text: renderPrompt("planoDeTratamento", {
          etapa: etapa || "plano inteiro",
          caso: JSON.stringify(context),
          conversa: prior ? `\nConversa até aqui:\n${prior}` : "",
        }),
      },
    ],
    0.2,
    true,
    5500,
  );
  const clean = text.trim().slice(0, 24000);
  if (!clean) throw new HttpError(502, "A minuta voltou vazia.");
  return clean;
}

export async function draftProblemNotes(context: unknown, problemas: { id: string; etapa: string; achado: string }[]) {
  requireKey("A redação automática não está configurada neste servidor.");
  const text = await generate(
    [{
      text: renderPrompt("notasDosProblemas", {
        caso: JSON.stringify(context),
        problemas: JSON.stringify(problemas),
      }),
    }],
    0.2,
    true,
    3500,
  );
  const clean = text.trim();
  if (!clean) throw new HttpError(502, "A leitura dos problemas voltou vazia.");
  return clean;
}

export async function draftCaseOptions(context: unknown) {
  requireKey("A redação automática não está configurada neste servidor.");
  const text = await generate(
    [{
      text: renderPrompt("alternativasDoCaso", { caso: JSON.stringify(context) }),
    }],
    0.2,
    true,
    4000,
  );
  const clean = text.trim();
  if (!clean) throw new HttpError(502, "As alternativas voltaram vazias.");
  return clean;
}

export async function proposeRule(clinicalText: string) {
  requireKey("A proposta automática não está configurada neste servidor.");
  const text = await generate(
    [
      {
        text: renderPrompt("proporRegra", { texto: clinicalText.slice(0, 8000) }),
      },
    ],
    0.1,
    true,
  );
  try {
    const parsed = parseModelJson(text) as Record<string, unknown>;
    const definition = parsed.definition && typeof parsed.definition === "object" ? (parsed.definition as { kind?: string }) : { kind: "note" };
    if (definition.kind === "ceph-factor") definition.kind = "note";
    return {
      purpose: String(parsed.purpose ?? "").slice(0, 500),
      inputs: String(parsed.inputs ?? "").slice(0, 1000),
      formulas: String(parsed.formulas ?? "").slice(0, 1000),
      se: String(parsed.se ?? "").slice(0, 2000),
      entao: String(parsed.entao ?? "").slice(0, 2000),
      classifications: String(parsed.classifications ?? "").slice(0, 2000),
      dependencies: String(parsed.dependencies ?? "").slice(0, 1000),
      exceptions: String(parsed.exceptions ?? "").slice(0, 1000),
      requiredData: String(parsed.requiredData ?? "").slice(0, 1000),
      foundation: String(parsed.foundation ?? "").slice(0, 2000),
      definition,
    };
  } catch {
    throw new HttpError(502, "Não consegui transformar esse texto em proposta.");
  }
}
