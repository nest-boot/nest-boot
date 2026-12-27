import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/thread-ui/button/index.js";
import { Select } from "@/components/thread-ui/select/index.js";
import { useAbility } from "@/contexts/ability-context.js";
import { graphql } from "@/gql/index.js";
import { useLabelCatalog } from "../hooks/use-label-catalog.js";
import { LabelChip } from "./label-chip.js";
import type { ReactNode } from "react";

const issueGroups = graphql(`
  query IssueDisplayGroups($after: String, $filter: IssueLabelFilter) {
    labels: issueLabels(first: 100, after: $after, filter: $filter) {
      edges {
        node {
          id
          name
          isGroup
          color
          groupType
          retiredAt
          parent {
            id
            name
            groupType
          }
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`);
const projectGroups = graphql(`
  query ProjectDisplayGroups($after: String, $filter: ProjectLabelFilter) {
    labels: projectLabels(first: 100, after: $after, filter: $filter) {
      edges {
        node {
          id
          name
          isGroup
          color
          groupType
          retiredAt
          parent {
            id
            name
            groupType
          }
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`);

type View = { groupByLabel?: string; labelColumn?: string };
export type DisplayGroup = {
  id: string;
  name: string;
  children: Map<string, Child>;
};
type Child = { id: string; name: string; color: string };
type Row = { labelIds?: Array<string> };

export function useLabelView(
  subject: "IssueLabel" | "ProjectLabel",
  search: View,
  change: (next: View) => void,
) {
  const { t } = useTranslation("label");
  const allowed = useAbility().can("read", subject);
  const selected = [
    ...new Set(
      [search.groupByLabel, search.labelColumn].filter((id): id is string =>
        Boolean(id),
      ),
    ),
  ];
  const document = subject === "IssueLabel" ? issueGroups : projectGroups;
  // Keep both selects mounted while the selected groups' contents change.
  const catalog = useLabelCatalog(document, !allowed, { is_group: true });
  const children = useLabelCatalog(document, !allowed || !selected.length, {
    parent_id: { $in: selected },
  });
  const groups = catalog.groups;
  const error = catalog.error ?? children.error;
  const items = [
    { value: "", label: t("none") },
    ...groups.map((group) => ({ value: group.id, label: group.name })),
  ];
  function lookup(id?: string) {
    const value = groups.find((g) => g.id === id);
    if (!value) return;
    return {
      ...value,
      children: new Map(
        children.labels
          .filter((l) => l.parent?.id === id)
          .map((l) => [l.id, l]),
      ),
    };
  }
  const column = lookup(search.labelColumn);
  const group = lookup(search.groupByLabel);
  const controls =
    allowed && error ? (
      <p role="alert">{t("load_failed")}</p>
    ) : allowed && groups.length > 0 ? (
      <>
        <Select<string>
          label={t("group_by")}
          className="w-auto min-w-40"
          items={items}
          value={group?.id ?? ""}
          onValueChange={(v) => change({ groupByLabel: v || undefined })}
        />
        <Select<string>
          label={t("column")}
          className="w-auto min-w-40"
          items={items}
          value={column?.id ?? ""}
          onValueChange={(v) => change({ labelColumn: v || undefined })}
        />
      </>
    ) : null;
  return { group, column, controls };
}

function matching(row: Row, group: DisplayGroup) {
  return (row.labelIds ?? []).flatMap((id) => group.children.get(id) ?? []);
}

export function LabelCell({ row, column }: { row: Row; column: DisplayGroup }) {
  const labels = matching(row, column);
  return (
    <span className="flex flex-wrap gap-1">
      {labels.length
        ? labels.map((l) => (
            <LabelChip key={l.id} label={{ name: l.name, color: l.color }} />
          ))
        : "—"}
    </span>
  );
}

export function LabelSections<T extends Row>({
  items,
  group,
  children,
}: {
  items: Array<T>;
  group?: DisplayGroup;
  children: (rows: Array<T>) => ReactNode;
}) {
  const { t } = useTranslation("label");
  if (!group || !items.length) return children(items);
  const buckets = new Map<string, { label: Child; rows: Array<T> }>();
  const other: Array<T> = [];
  for (const row of items) {
    const labels = matching(row, group);
    if (!labels.length) other.push(row);
    for (const label of labels) {
      const bucket = buckets.get(label.id) ?? { label, rows: [] };
      bucket.rows.push(row);
      buckets.set(label.id, bucket);
    }
  }
  return (
    <div className="space-y-5">
      {[...buckets.values()]
        .sort((a, b) => a.label.name.localeCompare(b.label.name))
        .map(({ label, rows }) => (
          <section key={label.id} className="space-y-2">
            <h3 className="font-medium">
              {label.name} · {rows.length}
            </h3>
            {children(rows)}
          </section>
        ))}
      {other.length > 0 && (
        <section className="space-y-2">
          <h3 className="font-medium">
            {t("other")} · {other.length}
          </h3>
          {children(other)}
        </section>
      )}
    </div>
  );
}

// Append instead of replacing the current page so a bucket can span multiple pages.
export function GroupContinuation({
  page,
  load,
}: {
  page: { hasNextPage: boolean; endCursor: string | null };
  load: (after: string) => Promise<void>;
}) {
  const { t } = useTranslation(["label", "common"]);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState(false);
  const after = page.endCursor;
  if (!page.hasNextPage || !after) return null;
  return (
    <>
      <Button
        variant="outline"
        disabled={pending}
        onClick={() => {
          setFailed(false);
          setPending(true);
          void load(after)
            .catch(() => setFailed(true))
            .finally(() => setPending(false));
        }}
      >
        {t("common:action.load_more")}
      </Button>
      {failed && <p role="alert">{t("load_failed")}</p>}
    </>
  );
}
