import { NextResponse } from "next/server";
import { COOKIE, VIEW_COOKIE, assertLoginAllowed, authenticate, clearLoginFailures, createToken, markLoginFailure, publicUser, requireMethodology, requireUser, sessionOptions, userForView } from "@/lib/server/auth";
import { adminState, addReference, createProtocol, createRule, createTest, deleteReference, proposeRuleDraft, retireComplaint, runTest, saveComplaint, updateProtocol, updateRule } from "@/lib/server/admin";
import {
  addDocumentation,
  addImages,
  assertPatient,
  createPatient,
  createPersonalComplaint,
  createTreatment,
  deleteImage,
  deletePatient,
  deleteTreatment,
  extractCeph,
  generateCaseOptions,
  generateDraft,
  generateProblemNotes,
  planChat,
  saveCaseReview,
  imageFile,
  listPatients,
  loadWorkspace,
  patientChart,
  patientPhoto,
  saveAnswer,
  saveCephMeta,
  saveConclusion,
  saveMeasurement,
  savePlan,
  saveStage,
  setPatientPhoto,
  updateImage,
  updatePatient,
  restoreConclusion,
} from "@/lib/server/clinic";
import { all, get } from "@/lib/server/db";
import { clientIp, handle, json, readJson } from "@/lib/server/http";
import type { AnswerValue } from "@/lib/domain/questions";
import { parseDecimal } from "@/lib/domain/format";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function filesFrom(form: FormData) {
  return form.getAll("files").filter((item): item is File => item instanceof File && item.size > 0);
}

async function dispatch(req: Request, path: string[]) {
  const [root, id, third, fourth, fifth] = path;

  if (root === "auth" && id === "login" && req.method === "POST") {
    const body = await readJson<{ email?: string; password?: string }>(req);
    const email = String(body.email ?? "");
    const password = String(body.password ?? "");
    if (!email.trim() || !password) return json({ error: "Informe email e senha." }, 400);
    const users = get<{ n: number }>(`SELECT COUNT(*) AS n FROM users`);
    if (!users?.n) return json({ error: "O acesso ainda não foi configurado." }, 503);
    const ip = clientIp(req);
    assertLoginAllowed(ip);
    const user = authenticate(email, password);
    if (!user) {
      markLoginFailure(ip);
      return json({ error: "Email ou senha incorretos." }, 401);
    }
    clearLoginFailures(ip);
    const res = json({ user: publicUser(user) });
    res.cookies.set(COOKIE, createToken(user.id), sessionOptions);
    return res;
  }

  if (root === "auth" && id === "logout" && req.method === "POST") {
    const res = json({ ok: true });
    res.cookies.set(COOKIE, "", { ...sessionOptions, maxAge: 0 });
    return res;
  }

  if (root === "auth" && id === "view" && req.method === "POST") {
    const body = await readJson<{ view?: string }>(req);
    const view = body.view === "admin" ? "admin" : "usuario";
    const res = json({ user: publicUser(userForView(view)) });
    res.cookies.set(VIEW_COOKIE, view, sessionOptions);
    return res;
  }

  const user = await requireUser();
  if (root === "auth" && id === "me" && req.method === "GET") return json({ user: publicUser(user) });

  if (root === "patients" && !id && req.method === "GET") return json({ patients: listPatients() });
  if (root === "patients" && !id && req.method === "POST") return json({ patient: createPatient(assertPatient(await readJson(req))) }, 201);
  if (root === "patients" && id && !third && req.method === "GET") return json(patientChart(id));
  if (root === "patients" && id && !third && req.method === "PATCH") return json({ patient: updatePatient(id, assertPatient(await readJson(req))) });
  if (root === "patients" && id && !third && req.method === "DELETE") {
    deletePatient(id);
    return json({ ok: true });
  }
  if (root === "patients" && id && third === "photo" && req.method === "GET") {
    const photo = patientPhoto(id);
    if (!photo) return new NextResponse("Sem foto.", { status: 404 });
    return new NextResponse(new Uint8Array(photo.bytes), { headers: { "Content-Type": photo.mime, "Cache-Control": "private, max-age=3600" } });
  }
  if (root === "patients" && id && third === "photo" && req.method === "POST") {
    const form = await req.formData();
    const file = form.get("photo");
    if (!(file instanceof File)) return json({ error: "Escolha uma foto." }, 400);
    return json({ patient: await setPatientPhoto(id, file) });
  }
  if (root === "patients" && id && third === "treatments" && req.method === "POST") {
    const form = await req.formData();
    const created = await createTreatment(id, String(form.get("docDate") ?? ""), String(form.get("phase") ?? ""), filesFrom(form));
    return json(created, 201);
  }

  if (root === "treatments" && id && !third && req.method === "DELETE") {
    deleteTreatment(id);
    return json({ ok: true });
  }
  if (root === "treatments" && id && third === "documentations" && req.method === "POST") {
    const form = await req.formData();
    const created = await addDocumentation(id, String(form.get("docDate") ?? ""), String(form.get("phase") ?? ""), filesFrom(form));
    return json(created, 201);
  }

  if (root === "documentations" && id && !third && req.method === "GET") return json(loadWorkspace(id));
  if (root === "documentations" && id && third === "answers" && fourth && req.method === "PUT") {
    saveAnswer(id, fourth, await readJson<AnswerValue>(req));
    return json({ ok: true });
  }
  if (root === "documentations" && id && third === "stages" && fourth && req.method === "POST") {
    const body = await readJson<{ mode?: "draft" | "complete" }>(req);
    return json(saveStage(id, Number(fourth), body.mode === "complete" ? "complete" : "draft"));
  }
  if (root === "documentations" && id && third === "ceph" && fourth === "measure" && req.method === "PUT") {
    const body = await readJson<{ code?: string; measured?: string | number | null; uncertain?: boolean }>(req);
    const measured = body.measured == null || body.measured === "" ? null : typeof body.measured === "number" ? body.measured : parseDecimal(String(body.measured));
    if (body.measured != null && body.measured !== "" && measured == null) return json({ error: "Número inválido." }, 400);
    return json(saveMeasurement(id, String(body.code ?? ""), measured, Boolean(body.uncertain)));
  }
  if (root === "documentations" && id && third === "ceph" && fourth === "meta" && req.method === "PUT") {
    const body = await readJson<{ cervicalStage?: string; growthDirection?: string }>(req);
    return json(saveCephMeta(id, String(body.cervicalStage ?? ""), String(body.growthDirection ?? "")));
  }
  if (root === "documentations" && id && third === "ceph" && fourth === "conclusions" && fifth && path[5] === "restore" && req.method === "POST") {
    return json(restoreConclusion(id, fifth));
  }
  if (root === "documentations" && id && third === "ceph" && fourth === "conclusions" && fifth && req.method === "PUT") {
    const body = await readJson<{ value?: string; isProblem?: boolean }>(req);
    return json(saveConclusion(id, fifth, String(body.value ?? ""), Boolean(body.isProblem)));
  }
  if (root === "documentations" && id && third === "ceph" && fourth === "extract" && req.method === "POST") {
    const body = await readJson<{ imageId?: string; classify?: boolean }>(req);
    return json(await extractCeph(id, String(body.imageId ?? ""), Boolean(body.classify)));
  }
  if (root === "documentations" && id && third === "plan" && fourth === "draft" && req.method === "POST") {
    return json({ plan: await generateDraft(id) });
  }
  if (root === "documentations" && id && third === "plan" && fourth === "notes" && req.method === "POST") {
    return json({ plan: await generateProblemNotes(id) });
  }
  if (root === "documentations" && id && third === "plan" && fourth === "options" && req.method === "POST") {
    return json({ plan: await generateCaseOptions(id) });
  }
  if (root === "documentations" && id && third === "plan" && fourth === "review" && req.method === "PUT") {
    const body = await readJson<{ considera?: Record<string, boolean>; fora?: Record<string, boolean>; order?: string[]; escolhida?: string }>(req);
    return json({ plan: saveCaseReview(id, body) });
  }
  if (root === "documentations" && id && third === "plan" && fourth === "chat" && req.method === "POST") {
    const body = await readJson<{ text?: string; restart?: boolean }>(req);
    return json({ plan: await planChat(id, String(body.text ?? ""), Boolean(body.restart)) });
  }
  if (root === "documentations" && id && third === "plan" && !fourth && req.method === "GET") {
    return json({ plan: loadWorkspace(id).plan, progress: loadWorkspace(id).progress });
  }
  if (root === "documentations" && id && third === "plan" && !fourth && req.method === "PUT") {
    const body = await readJson<{ draft?: string; order?: string[]; confirm?: boolean; proposal?: unknown }>(req);
    return json({ plan: savePlan(id, body) });
  }
  if (root === "documentations" && id && third === "images" && req.method === "POST") {
    const form = await req.formData();
    return json({ images: await addImages(id, filesFrom(form)) });
  }

  if (root === "images" && id && !third && req.method === "GET") {
    const image = imageFile(id);
    return new NextResponse(new Uint8Array(image.bytes), {
      headers: { "Content-Type": image.mime, "Cache-Control": "private, max-age=86400", "Content-Disposition": `inline; filename="${encodeURIComponent(image.name)}"` },
    });
  }
  if (root === "images" && id && req.method === "PATCH") {
    const body = await readJson<{ classification?: string }>(req);
    return json({ images: updateImage(id, String(body.classification ?? "")) });
  }
  if (root === "images" && id && req.method === "DELETE") return json({ images: deleteImage(id) });

  if (root === "complaints" && !id && req.method === "GET") {
    return json({
      complaints: all<{ id: string; label: string; scope: string }>(
        `SELECT id, label, scope FROM complaints WHERE status = 'aprovado' ORDER BY scope, label COLLATE NOCASE`,
      ),
    });
  }
  if (root === "complaints" && req.method === "POST") {
    const body = await readJson<{ label?: string }>(req);
    return json({ complaint: createPersonalComplaint(String(body.label ?? "")) }, 201);
  }

  if (root === "admin") {
    requireMethodology(user);
    if (!id && req.method === "GET") return json(adminState());
    if (id === "rules" && !third && req.method === "POST") return json(createRule(await readJson(req)), 201);
    if (id === "rules" && third === "propose" && req.method === "POST") {
      const body = await readJson<{ text?: string }>(req);
      return json(await proposeRuleDraft(String(body.text ?? "")));
    }
    if (id === "rules" && third && req.method === "PATCH") return json(updateRule(third, await readJson(req)));
    if (id === "protocols" && !third && req.method === "POST") return json({ protocol: createProtocol(await readJson(req)) }, 201);
    if (id === "protocols" && third && req.method === "PATCH") return json({ protocol: updateProtocol(third, await readJson(req)) });
    if (id === "complaints" && req.method === "POST") {
      const body = await readJson<{ label?: string }>(req);
      saveComplaint(String(body.label ?? ""));
      return json({ ok: true });
    }
    if (id === "complaints" && third && req.method === "DELETE") {
      retireComplaint(third);
      return json({ ok: true });
    }
    if (id === "tests" && !third && req.method === "POST") {
      const body = await readJson<{ name?: string; input?: unknown; expected?: unknown }>(req);
      return json({ id: createTest(String(body.name ?? ""), body.input, body.expected) }, 201);
    }
    if (id === "tests" && third && fourth === "run" && req.method === "POST") return json(runTest(third));
    if (id === "references" && req.method === "POST") {
      const body = await readJson<{ ruleId?: string; title?: string; source?: string; note?: string }>(req);
      return json({ id: addReference(String(body.ruleId ?? ""), String(body.title ?? ""), String(body.source ?? ""), String(body.note ?? "")) }, 201);
    }
    if (id === "references" && third && req.method === "DELETE") {
      deleteReference(third);
      return json({ ok: true });
    }
  }

  return json({ error: "Não encontrado." }, 404);
}

export const GET = handle(dispatch);
export const POST = handle(dispatch);
export const PUT = handle(dispatch);
export const PATCH = handle(dispatch);
export const DELETE = handle(dispatch);
