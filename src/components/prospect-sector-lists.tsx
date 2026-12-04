import { useMemo, useState } from "react";
import { Download, FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { deliverFile } from "@/lib/download-file";
import { exportFilename, exportProspectsCsv, type ExportProspect } from "@/lib/prospect-export";
import { matchesProspectSector } from "@/lib/prospects-shared";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { groupProspectsBySector, labelOf, SECTORS } from "@/lib/prospects-shared";

export function ProspectSectorLists({ prospects, value, onChange }: {
  prospects: ExportProspect[];
  value: string;
  onChange: (value: string) => void;
}) {
  const [term, setTerm] = useState("");
  const [separator, setSeparator] = useState<"," | ";">(";");
  const exportRows = prospects.filter((prospect) => matchesProspectSector(prospect.sector, value));
  const lists = useMemo(() => groupProspectsBySector(prospects), [prospects]);
  const normalize = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("fr");
  const visible = lists.filter((list) => normalize(list.label).includes(normalize(term.trim())));
  const selected = lists.find((list) => list.value === value);
  const selectedLabel = value === "sans_metier" ? "Métier non renseigné" : labelOf(SECTORS, value);
  return (
    <section className="space-y-3 border-y border-border py-4" aria-label="Listes de prospects par métier">
      <h2 className="flex items-center gap-2 text-base font-600"><FolderOpen className="size-4" />Listes enregistrées par métier</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="list-search">Rechercher une liste</Label>
          <Input id="list-search" value={term} onChange={(event) => setTerm(event.target.value)} placeholder="Nom du métier…" />
        </div>
        <div className="space-y-1.5">
          <Label>Liste de prospects</Label>
          <Select value={value} onValueChange={onChange}>
            <SelectTrigger aria-label="Liste de prospects" className="h-auto min-h-9 w-full [&>span]:min-w-0 [&>span]:whitespace-normal [&>span]:text-left">
              <SelectValue>{value === "tous" ? `Tous les métiers (${prospects.length})` : `${selected?.label ?? selectedLabel} (${selected?.prospects.length ?? 0})`}</SelectValue>
            </SelectTrigger>
            <SelectContent className="max-w-[calc(100vw-2rem)]">
              <SelectItem value="tous">Tous les métiers ({prospects.length})</SelectItem>
              {value !== "tous" && !selected && <SelectItem value={value} className="whitespace-normal break-words">{selectedLabel} (0)</SelectItem>}
              {visible.map((list) => <SelectItem key={list.value} value={list.value} className="whitespace-normal break-words">{list.label} ({list.prospects.length})</SelectItem>)}
              {!visible.length && <p className="p-2 text-sm text-muted-foreground">Aucune liste trouvée</p>}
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
          const blob = new Blob([exportProspectsCsv(exportRows, separator)], { type: "text/csv;charset=utf-8" });
          void deliverFile(blob, exportFilename(value === "tous" ? "tous-les-metiers" : selected?.label ?? selectedLabel)).catch(() => toast.error("Le téléchargement a échoué. Réessayez."));
        }}><Download className="size-4" />Exporter la liste ({exportRows.length})</Button>
      </div>
    </section>
  );
}