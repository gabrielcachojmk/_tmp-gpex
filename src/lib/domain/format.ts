export function pad(n: number) {
  return String(n).padStart(2, "0");
}

export function toISODate(input: string): string | null {
  const text = input.trim();
  const br = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  let year = 0;
  let month = 0;
  let day = 0;
  if (br) {
    day = Number(br[1]);
    month = Number(br[2]);
    year = Number(br[3]);
  } else if (iso) {
    year = Number(iso[1]);
    month = Number(iso[2]);
    day = Number(iso[3]);
  } else {
    return null;
  }
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  if (year < 1900) return null;
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  if (date > today) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

export function formatBR(iso: string) {
  const [year, month, day] = iso.slice(0, 10).split("-");
  if (!year || !month || !day) return iso;
  return `${day}/${month}/${year}`;
}

export function dateFromISO(iso: string) {
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

export function ageParts(birthISO: string, at = new Date()) {
  const birth = dateFromISO(birthISO);
  let years = at.getFullYear() - birth.getFullYear();
  let months = at.getMonth() - birth.getMonth();
  if (at.getDate() < birth.getDate()) months -= 1;
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return { years: Math.max(0, years), months: Math.max(0, months) };
}

export function ageLabel(birthISO: string, at = new Date()) {
  const { years, months } = ageParts(birthISO, at);
  return `${years}a ${months}m`;
}

export function maskDate(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  const parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean);
  return parts.join("/");
}

export function maskPhone(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (!digits) return "";
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function phoneDigits(value: string) {
  return value.replace(/\D/g, "").slice(0, 11);
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function sexShort(sex: "M" | "F") {
  return sex === "F" ? "Fem" : "Masc";
}

export function sexLabel(sex: "M" | "F") {
  return sex === "F" ? "Feminino" : "Masculino";
}

export function planLabel(number: number) {
  return `Planejamento ${String(number).padStart(2, "0")}`;
}

export function formatDecimal(value: number) {
  const rounded = Math.round(value * 100) / 100;
  return String(rounded).replace(".", ",");
}

export function parseDecimal(raw: string): number | null {
  const text = raw.trim().replace(/\s/g, "").replace(",", ".");
  if (!text || text === "+" || text === "-" || text === "." || text === "+." || text === "-.") return null;
  if (!/^[+-]?\d+(\.\d+)?$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

export function formatLocal(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return formatBR(iso);
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}
