export function cityKey(city: string | null) {
  return city?.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("fr").replace(/\s+/g, " ") || "sans_ville";
}

export function matchesProspectCity(city: string | null, filter: string) {
  return filter === "tous" || cityKey(city) === filter;
}

export function groupProspectsByCity<T extends { city: string | null }>(prospects: T[]) {
  const groups = new Map<string, { value: string; label: string; prospects: T[] }>();
  for (const prospect of prospects) {
    const value = cityKey(prospect.city);
    const group = groups.get(value) ?? { value, label: prospect.city?.trim() || "Ville non renseignée", prospects: [] };
    group.prospects.push(prospect);
    groups.set(value, group);
  }
  return [...groups.values()].sort((a, b) => a.label.localeCompare(b.label, "fr"));
}

export function listKpis(rows: Array<{ status: string }>) {
  const count = (statuses: string[]) => rows.filter((row) => statuses.includes(row.status)).length;
  const contacted = count(["contacte", "reponse_recue", "interesse", "rdv_a_prendre", "rdv_effectue", "visite_technique", "devis_envoye", "negociation", "converti"]);
  return { total: rows.length, aContacter: count(["a_contacter"]), contactes: contacted, reponses: count(["reponse_recue"]), interesses: count(["interesse"]), rdv: count(["rdv_a_prendre", "rdv_effectue"]), devis: count(["devis_envoye"]), gagnes: count(["converti"]), perdus: count(["perdu"]), contactRate: rows.length ? Math.round(contacted / rows.length * 100) : null };
}