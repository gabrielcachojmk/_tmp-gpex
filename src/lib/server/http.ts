import { NextResponse } from "next/server";

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export function assertSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!origin || !host) return;
  const url = new URL(origin);
  if (url.host !== host) throw new HttpError(403, "Origem recusada.");
}

export async function readJson<T>(req: Request) {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, "Dados inválidos.");
  }
}

export function clientIp(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

export function handle(fn: (req: Request, path: string[]) => Promise<Response> | Response) {
  return async (req: Request, ctx: { params: Promise<{ path?: string[] }> }) => {
    try {
      if (req.method !== "GET" && req.method !== "HEAD") assertSameOrigin(req);
      const { path = [] } = await ctx.params;
      return await fn(req, path);
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, error.status);
      console.error(error);
      return json({ error: "Não foi possível concluir." }, 500);
    }
  };
}
