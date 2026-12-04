import { describe, expect, test } from "bun:test";
import {
  CONTACTED_STATUSES,
  PIPELINE_COLUMNS,
  PROSPECT_STATUS_VALUES,
  defaultOpportunityType,
  prospectPatchSchema,
  prospectSearchSchema,
  scoreProspect,
  SECTORS,
  filterSectors,
  groupProspectsBySector,
  matchesProspectSector,
  prospectImportSchema,
} from "@/lib/prospects-shared";
import nafSectors from "@/lib/naf-sectors.json";

describe("Imported NAF occupations", () => {
  test("includes all occupations and codes from both spreadsheet classifications", () => {
    expect(nafSectors).toHaveLength(1235);
    const codes = new Set(nafSectors.flatMap((sector) => sector.codes));
    expect([...codes].filter((code) => code.startsWith("2025:"))).toHaveLength(747);
    expect([...codes].filter((code) => code.startsWith("rev2:"))).toHaveLength(732);
    expect(new Set(nafSectors.map((sector) => sector.label)).size).toBe(1235);
    for (const entry of nafSectors) {
      expect(SECTORS.find((sector) => sector.value === entry.value)?.query).toBe(entry.label);
      expect(prospectSearchSchema.safeParse({ sector: entry.value, area: "Pantin", radiusKm: 10 }).success).toBe(true);
    }
  });

  test("preserves existing search options and searches occupations by name or code", () => {
    expect(SECTORS.find((sector) => sector.value === "entreprise_nettoyage")?.query).toBe("entreprise de nettoyage");
    expect(filterSectors("01.11Y").some((sector) => sector.query.includes("Culture de céréales"))).toBe(true);
    expect(filterSectors("cereales").some((sector) => sector.query.includes("Culture de céréales"))).toBe(true);
    expect(filterSectors("zzzz-no-occupation")).toHaveLength(0);
  });
});

describe("CRM prospect rules", () => {
  test("keeps saved prospects in distinct occupation lists without copying them", () => {
    const records = [
      { id: "a", sector: "hôtel" },
      { id: "b", sector: "entreprise_nettoyage" },
      { id: "c", sector: "hôtel" },
      { id: "d", sector: null },
    ];
    const groups = groupProspectsBySector(records);
    expect(groups).toHaveLength(3);
    expect(groups.find((group) => group.value === "hôtel")?.prospects.map((p) => p.id)).toEqual(["a", "c"]);
    expect(groups.find((group) => group.value === "sans_metier")?.prospects.map((p) => p.id)).toEqual(["d"]);
    expect(records.filter((p) => matchesProspectSector(p.sector, "entreprise_nettoyage")).map((p) => p.id)).toEqual(["b"]);
    expect(records.filter((p) => matchesProspectSector(p.sector, "tous"))).toHaveLength(4);
  });

  test("imports use a valid selected occupation while legacy imports remain accepted", () => {
    expect(prospectImportSchema.parse({ text: "Entreprise;contact@example.test", sector: "hôtel" }).sector).toBe("hôtel");
    expect(prospectImportSchema.safeParse({ text: "Entreprise;contact@example.test", sector: "inconnu" }).success).toBe(false);
    expect(prospectImportSchema.safeParse({ text: "Entreprise;contact@example.test" }).success).toBe(true);
  });

  test("covers every supported prospect status", () => {
    const pipelineStatuses = PIPELINE_COLUMNS.flatMap((column) => column.statuses);
    expect(new Set(pipelineStatuses)).toEqual(new Set(PROSPECT_STATUS_VALUES));
    expect(PROSPECT_STATUS_VALUES).toHaveLength(14);
  });

  test("contacted statuses are a subset of supported statuses", () => {
    expect(CONTACTED_STATUSES.every((status) => PROSPECT_STATUS_VALUES.includes(status))).toBe(true);
    expect(CONTACTED_STATUSES).toContain("contacte");
    expect(CONTACTED_STATUSES).toContain("converti");
    expect(CONTACTED_STATUSES).not.toContain("a_contacter");
  });

  test("defaults cleaning sectors to subcontracting", () => {
    expect(defaultOpportunityType("entreprise_nettoyage")).toBe("sous_traitance");
    expect(defaultOpportunityType("societe_proprete")).toBe("sous_traitance");
    expect(defaultOpportunityType("hôtel")).toBe("vente_directe");
    expect(defaultOpportunityType(null)).toBe("vente_directe");
  });

  test("scores a reachable local cleaning prospect within bounds", () => {
    const score = scoreProspect({
      postalCode: "93000",
      website: "https://example.test",
      phone: "0102030405",
      email: "contact@example.test",
      reviewsCount: 25,
      sector: "entreprise_nettoyage",
    });

    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(100);
    expect(score).toBe(100);
  });

  test("validates prospect search and patch inputs", () => {
    expect(
      prospectSearchSchema.parse({
        sector: "entreprise de nettoyage",
        area: "Pantin",
        radiusKm: 10,
      }),
    ).toEqual({
      sector: "entreprise de nettoyage",
      area: "Pantin",
      radiusKm: 10,
    });

    expect(() =>
      prospectSearchSchema.parse({
        sector: "x",
        area: "Pantin",
        radiusKm: 100,
      }),
    ).toThrow();

    expect(
      prospectPatchSchema.parse({
        id: "00000000-0000-4000-8000-000000000001",
        email: "contact@example.test",
        phone: "0102030405",
      }),
    ).toMatchObject({ email: "contact@example.test" });

    expect(() =>
      prospectPatchSchema.parse({
        id: "00000000-0000-4000-8000-000000000001",
        email: "not-an-email",
      }),
    ).toThrow();
  });
});
