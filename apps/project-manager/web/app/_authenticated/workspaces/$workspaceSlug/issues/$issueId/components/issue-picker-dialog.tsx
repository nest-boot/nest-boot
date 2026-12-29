import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ResourcePicker } from "@/components/resource-picker.js";
import { EmbeddedIssueFilter } from "../../components/embedded-issue-filter.js";
import { useEmbeddedIssueSource } from "../../components/use-embedded-issue-source.js";
import type { EmbeddedIssue } from "../../components/embedded-issue-queries.js";
import type { ReactNode } from "react";

type Choice = Pick<EmbeddedIssue, "id" | "number" | "title">;

export function IssuePickerDialog({
  title,
  issueNumber,
  unparented = false,
  mode,
  initial,
  children,
  submitLabel,
  errorLabel,
  onPick,
  onChanged,
  onClose,
}: {
  title: string;
  issueNumber: number;
  unparented?: boolean;
  mode: "single" | "multiple";
  initial?: Choice;
  children?: ReactNode;
  submitLabel?: string;
  errorLabel: string;
  onPick: (id: string) => Promise<void>;
  onChanged: () => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation("issue");
  const [selected, setSelected] = useState<Array<Choice>>(
    initial ? [initial] : [],
  );
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState<Choice>();
  const [applied, setApplied] = useState<Array<string>>([]);

  const single = mode === "single";
  // A duplicate can only point to one original. Require a deliberate choice.
  if (single && selected.length > 1) setSelected([]);

  const { source, fields } = useEmbeddedIssueSource({
    kind: "picker",
    excludeNumber: issueNumber,
    unparented,
  });
  const selection = single
    ? ({
        mode,
        value: selected[0]?.id ?? null,
        onChange: (value: string | null, item: EmbeddedIssue) => {
          setFailed(undefined);
          setSelected(value === null ? [] : [item]);
        },
      } as const)
    : ({
        mode,
        value: selected.map((item) => item.id),
        onChange: (ids: Array<string>, page: Array<EmbeddedIssue>) => {
          setFailed(undefined);
          const choices = new Map(
            [...selected, ...page].map((item) => [item.id, item]),
          );
          setSelected(ids.map((id) => choices.get(id)!));
        },
      } as const);

  async function confirm() {
    if (!selected.length || pending) return;
    setPending(true);
    setFailed(undefined);
    // Mutations are per issue. Never resubmit a committed prefix on retry.
    for (const [index, issue] of selected.entries()) {
      try {
        await onPick(issue.id);
      } catch {
        const completed = selected.slice(0, index);
        setApplied((previous) => [
          ...previous,
          ...completed.map((item) => item.id),
        ]);
        setSelected(selected.slice(index));
        setFailed(issue);
        setPending(false);
        if (index > 0) await onChanged();
        return;
      }
    }
    onClose();
    await onChanged();
  }

  return (
    <ResourcePicker<EmbeddedIssue>
      title={title}
      pending={pending}
      onCancel={onClose}
      onConfirm={() => void confirm()}
      submitLabel={submitLabel ?? t("picker.done")}
      summary={
        single && selected[0]
          ? `#${selected[0].number} · ${selected[0].title}`
          : t("picker.selected", { count: selected.length })
      }
      feedback={
        failed && (
          <p role="alert" className="text-destructive text-sm">
            #{failed.number} · {errorLabel}
          </p>
        )
      }
      {...selection}
      source={source}
      columns={fields}
      label={t("field.title")}
      empty={t("empty")}
      Filter={EmbeddedIssueFilter}
      appliedIds={applied}
      getLabel={(issue) => `#${issue.number} · ${issue.title}`}
      renderItem={(issue) => (
        <>
          <span className="text-muted-foreground tabular-nums">
            #{issue.number}
          </span>
          <span className="min-w-0 flex-1 truncate" title={issue.title}>
            {issue.title}
          </span>
        </>
      )}
    >
      {children}
    </ResourcePicker>
  );
}
