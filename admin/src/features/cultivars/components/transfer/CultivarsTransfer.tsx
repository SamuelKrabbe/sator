import { useRef, useState } from "react";
import { MdFileDownload, MdFileUpload } from "react-icons/md";
import { CardActions } from "@/components/common";
import { toaster } from "@/components/ui";
import {
  CultivarsRepository,
  buildDetailsFile,
  detailsFileName,
  getCultivarSpecies,
  getCultivarsWithDetails,
  parseDetailsFile,
  planImport,
  runImport,
  useCultivars,
  type ImportPlan,
  type PlannedEntry,
  type SpeciesOption,
} from "@/features/cultivars";
import { useLanguage } from "@/i18n";
import { saveBlob } from "@/utils/download";
import { CultivarsImportDialog } from "./CultivarsImportDialog";
import { DetailsFilePicker } from "./DetailsFilePicker";
import { fileErrorText } from "./transferText";

/** De dev para prod sem redigitar: o catálogo inteiro sai num arquivo e volta por um plano revisado. */
export function CultivarsTransfer() {
  const { t } = useLanguage();
  const { refetch } = useCultivars();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [species, setSpecies] = useState<SpeciesOption[]>([]);
  const [reviewing, setReviewing] = useState(false);

  const fail = (description: string) =>
    toaster.create({ title: t("detailsTransfer.importErrorTitle"), description, type: "error", duration: 5000, closable: true });

  const handleExport = async () => {
    setBusy(true);
    try {
      const now = new Date();
      const file = buildDetailsFile(await getCultivarsWithDetails(), now);
      saveBlob(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }), detailsFileName(now));
      toaster.create({
        title: t("detailsTransfer.exportedToast"),
        description: t("detailsTransfer.exportedDescription", { count: file.cultivars.length }),
        type: "success",
        duration: 3000,
        closable: true,
      });
    } catch {
      toaster.create({ title: t("detailsTransfer.exportError"), type: "error", duration: 4000, closable: true });
    } finally {
      setBusy(false);
    }
  };

  const handleText = async (text: string) => {
    const parsed = parseDetailsFile(text);
    if (!parsed.ok) return fail(fileErrorText(t, parsed.error, parsed.version));
    setBusy(true);
    try {
      const [local, options] = await Promise.all([getCultivarsWithDetails(), getCultivarSpecies()]);
      setSpecies(options);
      setPlan(planImport(parsed.entries, local, options.map((s) => s.value)));
      setReviewing(true);
    } catch {
      fail(t("detailsTransfer.loadError"));
    } finally {
      setBusy(false);
    }
  };

  const handleRun = async (entries: PlannedEntry[], onProgress: (done: number, total: number) => void) => {
    const outcome = await runImport(entries, CultivarsRepository, onProgress);
    // A lista mostra as cultivares novas e as mudanças de identidade sem esperar o stream.
    void refetch();
    return outcome;
  };

  return (
    <>
      <CardActions
        flush
        triggerLabel={t("detailsTransfer.menuLabel")}
        actions={[
          { key: "export", label: t("detailsTransfer.exportCultivars"), icon: <MdFileDownload />, disabled: busy, onSelect: handleExport },
          { key: "import", label: t("detailsTransfer.importCultivars"), icon: <MdFileUpload />, disabled: busy, onSelect: () => inputRef.current?.click() },
        ]}
      />
      <DetailsFilePicker
        inputRef={inputRef}
        label={t("detailsTransfer.importCultivars")}
        onText={handleText}
        onError={(reason) => fail(t(reason === "tooLarge" ? "detailsTransfer.errorTooLarge" : "detailsTransfer.errorUnreadable"))}
      />
      <CultivarsImportDialog open={reviewing} plan={plan} species={species} run={handleRun} onClose={() => setReviewing(false)} />
    </>
  );
}
