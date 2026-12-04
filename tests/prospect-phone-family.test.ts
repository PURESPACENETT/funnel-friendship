import { describe, expect, test } from "bun:test";
import { extractPhones, normalizeFrenchPhone } from "../src/lib/prospect-phone";
import { groupProspectsByFamily, matchesProspectSector, sectorFamilyOf } from "../src/lib/prospects-shared";

describe("téléphones", () => {
  test("lien tel: et texte, format international normalisé, sans doublon", () => {
    const html = '<a href="tel:+33148453021">Appeler</a><p>Tél. 01.48.45.30.21 ou 07 59 48 30 21</p>';
    expect(extractPhones(html)).toEqual(["01 48 45 30 21", "07 59 48 30 21"]);
  });
  test("lien tel: encodé en entité HTML", () => {
    expect(extractPhones("<a href='tel:&#x2B;330177329499'>Appeler</a>")).toEqual(["01 77 32 94 99"]);
  });
  test("rejette les numéros fictifs", () => {
    expect(normalizeFrenchPhone("01 11 11 11 11")).toBeNull();
    expect(normalizeFrenchPhone("12345")).toBeNull();
  });
});

describe("secteurs d'activité", () => {
  test("métiers regroupés par section NAF", () => {
    expect(sectorFamilyOf("naf_rev2_88.91A")).toBe("Q");
    expect(sectorFamilyOf("agence immobilière")).toBe("L");
    expect(sectorFamilyOf("entreprise_nettoyage")).toBe("N");
    expect(matchesProspectSector("hôtel", "famille:I")).toBe(true);
    expect(matchesProspectSector("hôtel", "famille:L")).toBe(false);
    const groups = groupProspectsByFamily([{ sector: "syndic de copropriété" }, { sector: "agence immobilière" }, { sector: "hôtel" }]);
    expect(groups[0]).toMatchObject({ value: "famille:L" });
    expect(groups[0]!.prospects.length).toBe(2);
  });
});
