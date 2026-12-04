import { expect, test } from "bun:test";
import { METROPOLITAN_DEPARTMENTS, postalCodeInDepartment } from "@/lib/prospect-geography";
import { prospectSearchSchema } from "@/lib/prospects-shared";

test("supports all 96 metropolitan departments including Corsica, not overseas", () => {
  expect(METROPOLITAN_DEPARTMENTS).toHaveLength(96);
  expect(new Set(METROPOLITAN_DEPARTMENTS.map((d) => d.code)).size).toBe(96);
  for (const department of METROPOLITAN_DEPARTMENTS) {
    expect(prospectSearchSchema.safeParse({ sector: "hôtel", area: department.nom, departmentCode: department.code }).success).toBe(true);
  }
  expect(prospectSearchSchema.safeParse({ sector: "hôtel", area: "Guadeloupe", departmentCode: "971" }).success).toBe(false);
  expect(METROPOLITAN_DEPARTMENTS.some((d) => d.code === "2A")).toBe(true);
  expect(METROPOLITAN_DEPARTMENTS.some((d) => d.code === "2B")).toBe(true);
});

test("restricts results to the selected department and handles Corsican postal codes", () => {
  expect(postalCodeInDepartment("33000", "33")).toBe(true);
  expect(postalCodeInDepartment("75001", "33")).toBe(false);
  expect(postalCodeInDepartment("20000", "2A")).toBe(true);
  expect(postalCodeInDepartment("20169", "2A")).toBe(true);
  expect(postalCodeInDepartment("20200", "2B")).toBe(true);
  expect(postalCodeInDepartment("20600", "2A")).toBe(false);
  expect(postalCodeInDepartment(null, "33")).toBe(false);
});