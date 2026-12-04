import { expect, test } from "bun:test";
import { exportFilename, exportProspectsCsv, type ExportProspect } from "@/lib/prospect-export";

test("exports real contact fields, opt-out and valid quoted CSV", () => {
  const row: ExportProspect = { id: "p1", company_name: 'Hôtel "Paris"; Centre', sector: "hôtel", email: "contact@example.fr", phone: "0759483021", city: "Paris", postal_code: "75001", website: null, status: "contacte", contact_name: null, contact_title: null, contact_linkedin: null, do_not_contact: true };
  const csv = exportProspectsCsv([row]);
  expect(csv.startsWith("\uFEFF")).toBe(true);
  expect(csv).toContain('"Hôtel ""Paris""; Centre";"contact@example.fr";"0759483021"');
  expect(csv).toContain('"Contacté";"true";"p1"');
  expect(exportProspectsCsv([{ ...row, company_name: '=HYPERLINK("evil")' }], ",")).toContain('"\'=HYPERLINK(""evil"")","contact@example.fr"');
  expect(exportFilename("Hôtels / Paris")).toBe("pure-space-nett-hotels-paris.csv");
});