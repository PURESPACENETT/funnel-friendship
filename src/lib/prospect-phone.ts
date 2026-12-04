/** Extracts French phone numbers from a web page (tel: links first, then visible text). */
const PHONE_RE = /(?:\+|00)\s?33\s?\(?0?\)?\s?[1-9](?:[\s.\-]?\d{2}){4}|\b0[1-9](?:[\s.\-]?\d{2}){4}\b/g;

export function normalizeFrenchPhone(raw: string): string | null {
  let digits = raw.replace(/[^\d+]/g, "");
  if (digits.startsWith("+33")) digits = `0${digits.slice(3)}`;
  else if (digits.startsWith("0033")) digits = `0${digits.slice(4)}`;
  digits = digits.replace(/^00(?=[1-9])/, "0").replace(/\+/g, "");
  if (digits.length === 11 && digits.startsWith("00")) digits = digits.slice(1);
  if (!/^0[1-9]\d{8}$/.test(digits)) return null;
  if (/^0\d(\d)\1{7}$/.test(digits) || digits === "0123456789") return null; // numéros fictifs
  return digits.replace(/(\d{2})(?=\d)/g, "$1 ");
}

function decodeEntities(html: string): string {
  return html
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCharCode(Number(dec)))
    .replace(/&plus;/gi, "+")
    .replace(/&nbsp;/gi, " ");
}

export function extractPhones(rawHtml: string): string[] {
  const html = decodeEntities(rawHtml);
  const out: string[] = [];
  const push = (raw: string) => {
    const phone = normalizeFrenchPhone(raw);
    if (phone && !out.includes(phone)) out.push(phone);
  };
  for (const match of html.matchAll(/href\s*=\s*["']tel:([^"']+)["']/gi)) {
    const raw = match[1] ?? "";
    try { push(decodeURIComponent(raw)); } catch { push(raw); }
  }
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ");
  for (const match of text.matchAll(PHONE_RE)) push(match[0]);
  return out;
}
