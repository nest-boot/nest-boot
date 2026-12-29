import { useTranslation } from "react-i18next";
import { useAbility } from "@/contexts/ability-context.js";
import { graphql } from "@/gql/index.js";
import { useLabelCatalog } from "../hooks/use-label-catalog.js";
import { LabelChip } from "./label-chip.js";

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

type View = { labelColumn?: string };
export type DisplayGroup = {
  id: string;
  name: string;
  children: Map<string, Child>;
};
type Child = { id: string; name: string; color: string };
type Row = { labelIds?: Array<string> };

export function useLabelView(
  subject: "IssueLabel" | "ProjectLabel" | undefined,
  search: View,
) {
  const { t } = useTranslation("label");
  const ability = useAbility();
  const allowed = !!subject && ability.can("read", subject);
  const document = subject === "IssueLabel" ? issueGroups : projectGroups;
  const catalog = useLabelCatalog(document, !allowed, { is_group: true });
  const children = useLabelCatalog(document, !allowed || !search.labelColumn, {
    parent_id: { $in: search.labelColumn ? [search.labelColumn] : [] },
  });
  const groups = catalog.groups;
  const selected = groups.find(({ id }) => id === search.labelColumn);
  const error = catalog.error ?? children.error;
  const column = selected && {
    id: selected.id,
    name: selected.name,
    children: new Map(
      children.labels
        .filter((label) => label.parent?.id === selected.id)
        .map((label) => [label.id, label]),
    ),
  };
  const options = [
    { value: "", label: t("none") },
    ...groups.map((group) => ({ value: group.id, label: group.name })),
  ];
  const choice =
    allowed && !error && groups.length > 0
      ? {
          label: t("column"),
          options,
          value: column?.id ?? "",
        }
      : undefined;
  return {
    column,
    choice,
    withLabels: allowed && !!search.labelColumn,
    error: allowed && error ? t("load_failed") : undefined,
  };
}

export function LabelCell({ row, column }: { row: Row; column: DisplayGroup }) {
  const labels = (row.labelIds ?? []).flatMap(
    (id) => column.children.get(id) ?? [],
  );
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
