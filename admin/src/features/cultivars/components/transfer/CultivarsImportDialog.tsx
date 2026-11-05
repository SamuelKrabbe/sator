import { Badge, Box, Checkbox, Stack, Text } from "@chakra-ui/react";
import { useState, type ReactNode } from "react";
import { ConfirmDialog } from "@/components/common";
import {
  type ImportOutcome,
  type ImportPlan,
  type PlannedEntry,
  type SpeciesOption,
} from "@/features/cultivars";
import { useLanguage } from "@/i18n";
import { failureText, issueText } from "./transferText";

interface Props {
  open: boolean;
  plan: ImportPlan | null;
  species: SpeciesOption[];
  run: (entries: PlannedEntry[], onProgress: (done: number, total: number) => void) => Promise<ImportOutcome>;
  onClose: () => void;
}

const EMPTY_PLAN: ImportPlan = { entries: [], unchanged: 0, invalid: [] };

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <Stack gap={1}>
      <Text textStyle="label" color="text">{title}</Text>
      {hint && <Text textStyle="bodySm" color="muted">{hint}</Text>}
      {children}
    </Stack>
  );
}

function Lines({ children }: { children: ReactNode }) {
  return <Stack as="ul" listStyleType="none" gap={1}>{children}</Stack>;
}

/** Revisão, gravações e resultado no mesmo diálogo: as falhas precisam de um lugar para serem lidas. */
export function CultivarsImportDialog({ open, plan: given, species, run, onClose }: Props) {
  const plan = given ?? EMPTY_PLAN;
  const { t } = useLanguage();
  const [phase, setPhase] = useState<"review" | "running" | "done">("review");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [outcome, setOutcome] = useState<ImportOutcome | null>(null);
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());

  // Plano novo, revisão nova. Um quase igual começa desmarcado: um renome em outro lugar não pode virar duplicata aqui.
  const [prevPlan, setPrevPlan] = useState(plan);
  if (plan !== prevPlan) {
    setPrevPlan(plan);
    setPhase("review");
    setOutcome(null);
    setSkipped(new Set(plan.entries.filter((e) => e.nearMiss).map((e) => e.key)));
  }

  const created = plan.entries.filter((e) => e.create);
  const existing = plan.entries.filter((e) => e.existing);
  const withChanges = existing.filter((e) => e.changes.length > 0);
  const firstDetails = existing.filter((e) => e.detailsAction === "create").length;
  const replacedDetails = existing.filter((e) => e.detailsAction === "update").length;
  const toWrite = plan.entries.filter((e) => !e.create || !skipped.has(e.key));

  const speciesName = (value: string | null) => {
    if (value === null) return t("detailsTransfer.valueNoSpecies");
    const option = species.find((s) => s.value === value);
    return option ? `${option.label} (${value})` : value;
  };
  const changeValue = (field: "is_brs" | "species", value: boolean | string | null) =>
    field === "is_brs" ? t(value ? "detailsTransfer.valueYes" : "detailsTransfer.valueNo") : speciesName(value as string | null);

  const toggle = (key: string, checked: boolean) =>
    setSkipped((prev) => {
      const next = new Set(prev);
      if (checked) next.delete(key);
      else next.add(key);
      return next;
    });

  const handleConfirm = async () => {
    setPhase("running");
    setProgress({ done: 0, total: toWrite.length });
    const result = await run(toWrite, (done, total) => setProgress({ done, total }));
    setOutcome(result);
    setPhase("done");
  };

  const review = (
    <Stack gap={4} maxH="50dvh" overflowY="auto">
      {created.length > 0 && (
        <Section title={t("detailsTransfer.newTitle")} hint={t("detailsTransfer.newHint")}>
          <Stack gap={1}>
            {created.map((e) => (
              <Stack key={e.key} gap={0}>
                <Checkbox.Root
                  checked={!skipped.has(e.key)}
                  onCheckedChange={(c) => toggle(e.key, c.checked === true)}
                  minH={{ base: 12, md: "auto" }}
                >
                  <Checkbox.HiddenInput />
                  <Checkbox.Control _checked={{ bg: "primary", borderColor: "primary", color: "onPrimary" }} />
                  <Checkbox.Label textStyle="body" color="text" translate="no">
                    {e.name}
                    {e.create?.is_brs && " · BRS"}
                    {e.details && ` · ${t("detailsTransfer.newWithDetails")}`}
                  </Checkbox.Label>
                </Checkbox.Root>
                {e.nearMiss && (
                  <Box ps={6}>
                    <Badge bg="warningContainer" color="onWarningContainer" borderRadius="full" px={2} textStyle="label" translate="no">
                      {t("detailsTransfer.nearMiss", { name: e.nearMiss })}
                    </Badge>
                  </Box>
                )}
              </Stack>
            ))}
          </Stack>
        </Section>
      )}

      {withChanges.length > 0 && (
        <Section title={t("detailsTransfer.changesTitle")} hint={t("detailsTransfer.changesHint")}>
          <Lines>
            {withChanges.map((e) => (
              <Box as="li" key={e.key}>
                <Text textStyle="body" color="text" translate="no">{e.name}</Text>
                {e.changes.map((c) => (
                  <Text key={c.field} textStyle="bodySm" color="muted">
                    {t("detailsTransfer.changeLine", {
                      field: t(c.field === "is_brs" ? "detailsTransfer.fieldIsBrs" : "detailsTransfer.fieldSpecies"),
                      from: changeValue(c.field, c.from),
                      to: changeValue(c.field, c.to),
                    })}
                  </Text>
                ))}
              </Box>
            ))}
          </Lines>
        </Section>
      )}

      {(firstDetails > 0 || replacedDetails > 0) && (
        <Section title={t("detailsTransfer.detailsTitle")} hint={replacedDetails > 0 ? t("detailsTransfer.detailsReplaceHint") : undefined}>
          {firstDetails > 0 && <Text textStyle="body" color="text">{t("detailsTransfer.detailsFirst", { count: firstDetails })}</Text>}
          {replacedDetails > 0 && <Text textStyle="body" color="text">{t("detailsTransfer.detailsReplace", { count: replacedDetails })}</Text>}
        </Section>
      )}

      {plan.unchanged > 0 && <Text textStyle="body" color="muted">{t("detailsTransfer.unchanged", { count: plan.unchanged })}</Text>}

      {plan.invalid.length > 0 && (
        <Section title={t("detailsTransfer.invalidTitle")}>
          <Lines>
            {plan.invalid.map((i, n) => (
              <Text as="li" key={n} textStyle="bodySm" color="muted">
                {t("detailsTransfer.invalidLine", { name: i.name, reason: issueText(t, i.issue) })}
              </Text>
            ))}
          </Lines>
        </Section>
      )}

      {plan.entries.length === 0 && <Text textStyle="body" color="text">{t("detailsTransfer.nothingToWrite")}</Text>}
    </Stack>
  );

  const result = outcome && (
    <Stack gap={3} maxH="50dvh" overflowY="auto">
      <Text textStyle="body" color="text">{t("detailsTransfer.doneSaved", { count: outcome.saved.length })}</Text>
      {outcome.failed.length > 0 && (
        <Section title={t("detailsTransfer.doneFailed", { count: outcome.failed.length })}>
          <Lines>
            {outcome.failed.map((f) => (
              <Text as="li" key={f.name} textStyle="bodySm" color="danger">
                {t("detailsTransfer.failureLine", { name: f.name, error: failureText(t, f.error) })}
              </Text>
            ))}
          </Lines>
        </Section>
      )}
    </Stack>
  );

  return (
    <ConfirmDialog
      open={open}
      title={t(phase === "done" ? "detailsTransfer.doneTitle" : "detailsTransfer.reviewTitle")}
      description={
        phase === "review" ? t("detailsTransfer.reviewIntro")
          : phase === "running" ? t("detailsTransfer.running", progress)
            : undefined
      }
      confirmLabel={phase === "done" ? t("common.close") : t("detailsTransfer.confirm")}
      tone="warning"
      isLoading={phase === "running"}
      confirmDisabled={phase === "review" && toWrite.length === 0}
      hideCancel={phase === "done"}
      onConfirm={phase === "done" ? onClose : handleConfirm}
      onClose={() => phase !== "running" && onClose()}
    >
      {phase === "review" ? review : phase === "done" ? result : null}
    </ConfirmDialog>
  );
}
