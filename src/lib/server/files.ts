import fs from "node:fs";
import path from "node:path";
import { resolveData, uid } from "./db";
import { HttpError } from "./http";

const MAX_BYTES = 20 * 1024 * 1024;

export function sniff(buf: Buffer) {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (buf.length >= 8 && buf[0] === 0x89 && buf.toString("ascii", 1, 4) === "PNG") return { mime: "image/png", ext: "png" };
  if (buf.length >= 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return { mime: "image/webp", ext: "webp" };
  if (buf.length >= 6 && (buf.toString("ascii", 0, 6) === "GIF87a" || buf.toString("ascii", 0, 6) === "GIF89a")) return { mime: "image/gif", ext: "gif" };
  return null;
}

function isHeic(buf: Buffer) {
  if (buf.length < 12 || buf.toString("ascii", 4, 8) !== "ftyp") return false;
  const brand = buf.toString("ascii", 8, 16).toLowerCase();
  return brand.includes("hei") || brand.includes("mif1");
}

export function safeName(name: string) {
  const base = name.split(/[/\\]/).pop() ?? "imagem";
  const clean = base.replace(/[^\w.\- ()áàâãéêíóôõúçÁÀÂÃÉÊÍÓÔÕÚÇ]+/g, "").slice(0, 80);
  return clean || "imagem";
}

export async function saveUpload(file: File, folder: "uploads" | "photos") {
  if (!file || file.size <= 0) throw new HttpError(400, "Arquivo vazio.");
  if (file.size > MAX_BYTES) throw new HttpError(400, "A imagem passa de 20 MB.");
  const buf = Buffer.from(await file.arrayBuffer());
  if (isHeic(buf)) throw new HttpError(400, "Converta a foto HEIC para JPG antes de enviar.");
  const sniffed = sniff(buf);
  if (!sniffed) throw new HttpError(400, "Envie uma imagem JPG, PNG, WEBP ou GIF.");
  const rel = path.join(folder, `${uid()}.${sniffed.ext}`);
  const full = resolveData(rel);
  fs.writeFileSync(full, buf);
  return { storagePath: rel.replaceAll("\\", "/"), mime: sniffed.mime, name: safeName(file.name || `imagem.${sniffed.ext}`) };
}

export function removeFile(rel: string | null | undefined) {
  if (!rel) return;
  try {
    const full = resolveData(rel);
    if (fs.existsSync(full)) fs.unlinkSync(full);
  } catch {
    /* arquivo já ausente */
  }
}

export function readFile(rel: string) {
  const full = resolveData(rel);
  if (!fs.existsSync(full)) return null;
  return fs.readFileSync(full);
}
