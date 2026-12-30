import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ResourceTable } from "@/components/resource-table.js";
import { ResourceCard } from "@/components/resource-card.js";
import { Button } from "@/components/thread-ui/button/index.js";
import { createDataTableColumnHelper } from "@/components/thread-ui/data-table/index.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";
import { useDataView } from "@/hooks/use-data-view.js";
import { SubIssueLinker } from "../$issueId/components/sub-issue-linker.js";
import { useSubIssueActions } from "../$issueId/components/use-sub-issue-actions.js";
import { IssueEditor } from "./issue-editor.js";
import { EmbeddedIssueFilter } from "./embedded-issue-filter.js";
import { useEmbeddedIssueSource } from "./use-embedded-issue-source.js";
import { IssueTitle } from "./issue-title.js";
import type { IssueEditorOptions } from "./issue-editor.js";
import type { EmbeddedIssue } from "./embedded-issue-queries.js";

type Props =
  | { projectId: string }
  | {
      parentId: string;
      parentNumber: number;
      linking: boolean;
      onCloseLink: () => void;
      editable: boolean;
      createOptions?: IssueEditorOptions;
      onChanged: () => Promise<void>;
    };
const columns = createDataTableColumnHelper<EmbeddedIssue>();
export function EmbeddedIssueList(props: Props) {
  const { t } = useTranslation("issue");
  const [creating, setCreating] = useState(false);
  const sub = "parentId" in props ? props : undefined;
  const { source, fields } = useEmbeddedIssueSource(
    "parentId" in props
      ? { kind: "children", id: props.parentId }
      : { kind: "project", id: props.projectId },
  );
  const list = useDataView<EmbeddedIssue>({
    ...source,
    columns: columns.columns([
      columns.column("title", {
        listSlot: "title",
        header: t("field.title"),
        size: 240,
        render: (cell, { row }) => (
          <div {...cell} className="flex min-w-0 items-center gap-2">
            {actions.handle(row.original.id)}
            <IssueTitle issue={row.original} />
          </div>
        ),
      }),
      ...fields,
    ]),
  });
  const actions = useSubIssueActions({
    issues: list.data,
    editable: !!sub?.editable,
    manual:
      !list.filtered &&
      list.value.orderBy?.field === "SUB_ISSUE_POSITION" &&
      list.value.orderBy.direction === "ASC",
    refresh: list.refresh,
    onChanged: sub?.onChanged,
  });
  const refreshSubIssues = () =>
    refreshAfterMutation(() => Promise.all([list.refresh(), sub?.onChanged()]));
  return (
    <>
      <ResourceCard
        title={sub ? t("sub_issue.title") : t("title")}
        actions={
          sub?.createOptions && (
            <Button
              type="button"
              size="icon-sm"
              aria-label={t("sub_issue.create")}
              title={t("sub_issue.create")}
              disabled={
                actions.pending || !sub.createOptions.statusOptions.length
              }
              onClick={() => setCreating(true)}
            >
              <Plus aria-hidden />
            </Button>
          )
        }
        collapsed={
          !list.filtered &&
          !list.data.length &&
          !list.pagination &&
          !list.error &&
          !actions.failed
        }
      >
        <ResourceTable
          view={list}
          Filter={EmbeddedIssueFilter}
          empty={t("empty")}
          feedback={
            actions.failed && <p role="alert">{t("sub_issue.save_failed")}</p>
          }
          {...actions.tableProps}
        />
      </ResourceCard>
      {sub?.createOptions && creating && (
        <IssueEditor
          {...sub.createOptions}
          issue={null}
          fixedParent={{ id: sub.parentId, number: sub.parentNumber }}
          onClose={() => setCreating(false)}
          onSaved={async () => {
            setCreating(false);
            await refreshSubIssues();
          }}
        />
      )}
      {sub?.editable && sub.linking && (
        <SubIssueLinker
          parentId={sub.parentId}
          parentNumber={sub.parentNumber}
          onClose={sub.onCloseLink}
          onChanged={refreshSubIssues}
        />
      )}
    </>
  );
}
