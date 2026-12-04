import departments from "./france-departments.json";

// Source: https://geo.api.gouv.fr/departements?fields=nom,code
export const METROPOLITAN_DEPARTMENTS = departments;

export function postalCodeInDepartment(postalCode: string | null, code: string) {
  if (!postalCode || !/^\d{5}$/.test(postalCode)) return false;
  if (code === "2A") return postalCode.startsWith("20") && Number(postalCode) < 20200;
  if (code === "2B") return postalCode.startsWith("20") && Number(postalCode) >= 20200;
  return postalCode.startsWith(code);
}