import { useMemo, useState } from "react";
import { Download, FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { deliverFile } from "@/lib/download-file";
import { exportFilename, exportProspectsCsv, sortProspectsForExport, type ExportGrouping, type ExportProspect } from "@/lib/prospect-export";
import { groupProspectsByCity, matchesProspectCity } from "@/lib/prospect-list-filters";
import { matchesProspectSector } from "@/lib/prospects-shared";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FAMILY_PREFIX, familyLabel, groupProspectsByFamily, groupProspectsBySector, labelOf, SECTORS, sectorFamilyOf } from "@/lib/prospects-shared";

export function ProspectSectorLists({ prospects, value, onChange, city, onCityChange }: {
  prospects: ExportProspect[];
  value: string;
  onChange: (value: string) => void;
  city: string;
  onCityChange: (value: string) => void;
}) {
  const [term, setTerm] = useState("");
  const [separator, setSeparator] = useState<"," | ";">(";");
  const [grouping, setGrouping] = useState<ExportGrouping>("metier_ville");
  const exportRows = prospects.filter((prospect) => matchesProspectSector(prospect.sector, value) && matchesProspectCity(prospect.city, city));
  const cities = groupProspectsByCity(prospects.filter((prospect) => matchesProspectSector(prospect.sector, value)));
  const selectedCity = groupProspectsByCity(prospects).find((entry) => entry.value === city);
  const inCity = useMemo(() => prospects.filter((p) => matchesProspectCity(p.city, city)), [prospects, city]);
  const familyCode = value.startsWith(FAMILY_PREFIX) ? value.slice(FAMILY_PREFIX.length) : value === "tous" ? null : sectorFamilyOf(value);
  const familyValue = familyCode ? `${FAMILY_PREFIX}${familyCode}` : "tous";
  const families = useMemo(() => groupProspectsByFamily(inCity), [inCity]);
  const familyRows = familyCode ? inCity.filter((p) => sectorFamilyOf(p.sector) === familyCode) : inCity;
  const lists = useMemo(() => groupProspectsBySector(familyRows), [familyRows]);
  const normalize = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("fr");
  const visible = lists.filter((list) => normalize(list.label).includes(normalize(term.trim())));
  const selected = lists.find((list) => list.value === value);
  const isFamily = value.startsWith(FAMILY_PREFIX);
  const selectedLabel = isFamily ? familyLabel(familyCode ?? "") : value === "sans_metier" ? "Métier non renseigné" : labelOf(SECTORS, value);
  return (
    <section className="space-y-3 border-y border-border py-4" aria-label="Listes de prospects par métier et ville">
      <h2 className="flex items-center gap-2 text-base font-600"><FolderOpen className="size-4" />Listes par secteur, métier et ville</h2>
      <div className="space-y-1.5">
        <Label>Secteur d’activité</Label>
        <Select value={familyValue} onValueChange={onChange}>
          <SelectTrigger aria-label="Secteur d’activité" className="h-auto min-h-9 w-full [&>span]:min-w-0 [&>span]:whitespace-normal [&>span]:text-left">
            <SelectValue>{familyCode ? `${familyLabel(familyCode)} (${familyRows.length})` : `Tous les secteurs (${inCity.length})`}</SelectValue>
          </SelectTrigger>
          <SelectContent className="max-w-[calc(100vw-2rem)]">
            <SelectItem value="tous">Tous les secteurs ({inCity.length})</SelectItem>
            {familyCode && !families.some((f) => f.value === familyValue) && <SelectItem value={familyValue}>{familyLabel(familyCode)} (0)</SelectItem>}
            {families.map((f) => <SelectItem key={f.value} value={f.value} className="whitespace-normal break-words">{f.label} ({f.prospects.length})</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="list-search">Rechercher une liste</Label>
          <Input id="list-search" value={term} onChange={(event) => setTerm(event.target.value)} placeholder="Nom du métier…" />
        </div>
        <div className="space-y-1.5">
          <Label>Liste de prospects</Label>
          <Select value={value} onValueChange={onChange}>
            <SelectTrigger aria-label="Liste de prospects" className="h-auto min-h-9 w-full [&>span]:min-w-0 [&>span]:whitespace-normal [&>span]:text-left">
              <SelectValue>{value === "tous" || isFamily ? `Tous les métiers${isFamily ? " du secteur" : ""} (${exportRows.length})` : `${selected?.label ?? selectedLabel} (${selected?.prospects.length ?? 0})`}</SelectValue>
            </SelectTrigger>
            <SelectContent className="max-w-[calc(100vw-2rem)]">
              <SelectItem value={familyValue}>Tous les métiers{familyCode ? " du secteur" : ""} ({familyRows.length})</SelectItem>
              {value !== "tous" && !isFamily && !selected && <SelectItem value={value} className="whitespace-normal break-words">{selectedLabel} (0)</SelectItem>}
              {visible.map((list) => <SelectItem key={list.value} value={list.value} className="whitespace-normal break-words">{list.label} ({list.prospects.length})</SelectItem>)}
              {!visible.length && <p className="p-2 text-sm text-muted-foreground">Aucune liste trouvée</p>}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>Ville de la liste</Label>
          <Select value={city} onValueChange={onCityChange}>
            <SelectTrigger aria-label="Ville de la liste" className="h-auto min-h-9 w-full [&>span]:whitespace-normal"><SelectValue>{city === "tous" ? "Toutes les villes" : selectedCity?.label ?? "Ville non renseignée"}</SelectValue></SelectTrigger>
            <SelectContent className="max-w-[calc(100vw-2rem)]">
              <SelectItem value="tous">Toutes les villes</SelectItem>
              {city !== "tous" && !cities.some((entry) => entry.value === city) && <SelectItem value={city}>{selectedCity?.label ?? "Ville non renseignée"} (0)</SelectItem>}
              {cities.map((entry) => <SelectItem key={entry.value} value={entry.value}>{entry.label} ({entry.prospects.length})</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Classer l’export par</Label>
          <Select value={grouping} onValueChange={(next) => { if (next === "metier" || next === "ville" || next === "metier_ville") setGrouping(next); }}>
            <SelectTrigger aria-label="Classer l’export par" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="metier">Métier</SelectItem>
              <SelectItem value="ville">Ville</SelectItem>
              <SelectItem value="metier_ville">Métier puis ville</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Select value={separator} onValueChange={(next) => { if (next === "," || next === ";") setSeparator(next); }}>
          <SelectTrigger aria-label="Format CSV" className="w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value=";">CSV — point-virgule</SelectItem>
            <SelectItem value=",">CSV — virgule</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" disabled={!exportRows.length} onClick={() => {
          const blob = new Blob([exportProspectsCsv(sortProspectsForExport(exportRows, grouping), separator)], { type: "text/csv;charset=utf-8" });
          const filename = [value === "tous" ? "tous-les-metiers" : isFamily ? `secteur-${selectedLabel}` : selected?.label ?? selectedLabel, city === "tous" ? "toutes-les-villes" : selectedCity?.label ?? "sans-ville", grouping].join("-");
          void deliverFile(blob, exportFilename(filename)).catch(() => toast.error("Le téléchargement a échoué. Réessayez."));
        }}><Download className="size-4" />Exporter la liste ({exportRows.length})</Button>
      </div>
    </section>
  );
}