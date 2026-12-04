import { labelOf, PROSPECT_STATUSES, SECTORS } from "./prospects-shared";

export interface ExportProspect {
  id: string;
  company_name: string;
  sector: string | null;
  email: string | null;
  phone: string | null;
  city: string | null;
  postal_code: string | null;
  website: string | null;
  status: string;
  contact_name: string | null;
  contact_title: string | null;
  contact_linkedin: string | null;
  do_not_contact: boolean;
}

export function exportProspectsCsv(prospects: ExportProspect[], separator: "," | ";" = ";") {
  const cell = (value: string | null) => {
    const text = value ?? "";
    // Spreadsheet applications can execute formulas even inside quoted CSV cells.
    const safe = /^[\s]*[=+@-]/.test(text) ? `'${text}` : text;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const headers = ["company_name", "email", "phone", "city", "postal_code", "website", "sector", "contact_name", "contact_title", "linkedin_url", "status", "do_not_contact", "prospect_id"];
  const rows = prospects.map((p) => [p.company_name, p.email, p.phone, p.city, p.postal_code, p.website, labelOf(SECTORS, p.sector), p.contact_name, p.contact_title, p.contact_linkedin, labelOf(PROSPECT_STATUSES, p.status), p.do_not_contact ? "true" : "false", p.id]);
  return "\uFEFF" + [headers, ...rows].map((row) => row.map(cell).join(separator)).join("\r\n") + "\r\n";
}

export function exportFilename(label: string) {
  const slug = label.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100);
  return `pure-space-nett-${slug || "prospects"}.csv`;
}