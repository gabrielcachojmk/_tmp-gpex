export function meaningIncludes(meaning: string, text: string) {
  if (!meaning || !text) return false;
  if (text === "Classe I") return /Classe I(?!I)/.test(meaning);
  return meaning.includes(text);
}
