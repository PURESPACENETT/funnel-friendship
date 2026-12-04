import { expect, test } from "bun:test";
import { exportFilename, exportProspectsCsv, sortProspectsForExport, type ExportProspect } from "@/lib/prospect-export";
import { cityKey, groupProspectsByCity, listKpis, matchesProspectCity } from "@/lib/prospect-list-filters";
import { matchesProspectSector } from "@/lib/prospects-shared";

test("exports real contact fields, opt-out and valid quoted CSV", () => {
  const row: ExportProspect = { id: "p1", company_name: 'Hôtel "Paris"; Centre', sector: "hôtel", email: "contact@example.fr", phone: "0759483021", city: "Paris", postal_code: "75001", website: null, status: "contacte", contact_name: null, contact_title: null, contact_linkedin: null, do_not_contact: true };
  const csv = exportProspectsCsv([row]);
  expect(csv.startsWith("\uFEFF")).toBe(true);
  expect(csv).toContain('"Hôtel ""Paris""; Centre";"contact@example.fr";"0759483021"');
  expect(csv).toContain('"Contacté";"true";"p1"');
  expect(exportProspectsCsv([{ ...row, company_name: '=HYPERLINK("evil")' }], ",")).toContain('"\'=HYPERLINK(""evil"")","contact@example.fr"');
  expect(exportFilename("Hôtels / Paris")).toBe("pure-space-nett-hotels-paris.csv");
});

test("city-only and combined occupation/city lists include only matching records", () => {
  const records = [
    { id: "a", city: "Pantin", sector: "hôtel" },
    { id: "b", city: "Paris", sector: "hôtel" },
    { id: "c", city: " PANTIN ", sector: "entreprise_nettoyage" },
    { id: "d", city: null, sector: "hôtel" },
  ];
  expect(records.filter((p) => matchesProspectCity(p.city, "pantin")).map((p) => p.id)).toEqual(["a", "c"]);
  expect(records.filter((p) => matchesProspectCity(p.city, "pantin") && matchesProspectSector(p.sector, "hôtel")).map((p) => p.id)).toEqual(["a"]);
  expect(groupProspectsByCity(records)).toHaveLength(3);
  expect(groupProspectsByCity(records).find((g) => g.value === "pantin")?.prospects).toHaveLength(2);
  expect(matchesProspectCity(null, "sans_ville")).toBe(true);
  expect(cityKey(" Évry ")).toBe("evry");
});

test("CSV grouping sorts by occupation, city or both without mutating saved lists", () => {
  const base: ExportProspect = { id: "a", company_name: "Zulu", sector: "hôtel", email: null, phone: null, city: "Bordeaux", postal_code: "33000", website: null, status: "a_contacter", contact_name: null, contact_title: null, contact_linkedin: null, do_not_contact: false };
  const records = [base, { ...base, id: "b", company_name: "Alpha", city: "Paris" }, { ...base, id: "c", sector: "entreprise_nettoyage", city: "Pantin" }];
  expect(sortProspectsForExport(records, "metier").map((p) => p.id)).toEqual(["c", "b", "a"]);
  expect(sortProspectsForExport(records, "ville").map((p) => p.id)).toEqual(["a", "c", "b"]);
  expect(sortProspectsForExport(records, "metier_ville").map((p) => p.id)).toEqual(["c", "a", "b"]);
  expect(records.map((p) => p.id)).toEqual(["a", "b", "c"]);
});

test("selected city counters exclude other cities", () => {
  const rows = [{ city: "Pantin", status: "contacte" }, { city: "Paris", status: "converti" }, { city: "Pantin", status: "a_contacter" }];
  const kpis = listKpis(rows.filter((row) => matchesProspectCity(row.city, "pantin")));
  expect(kpis.total).toBe(2);
  expect(kpis.contactes).toBe(1);
  expect(kpis.gagnes).toBe(0);
  expect(kpis.contactRate).toBe(50);
});