import { useTranslation } from "react-i18next";

import { Link } from "@/components/link.js";
import { createDataTableColumnHelper } from "@/components/thread-ui/data-table/index.js";

import { useAbility } from "@/contexts/ability-context.js";
import { LabelCell } from "../../components/label-view.js";
import { WorkspaceDate } from "../../components/workspace-date.js";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context.js";
import { useWorkspaceToday } from "../../hooks/use-workspace-today.js";
import { IssueTitle } from "./issue-title.js";
import type { DisplayGroup } from "../../components/label-view.js";

import type { ListedIssue } from "./use-issue-list.js";
import type { useEstimation } from "./use-estimation.js";

const helper = createDataTableColumnHelper<ListedIssue>();

export function useIssueColumns(
  estimation: ReturnType<typeof useEstimation>,
  statusName: (status: ListedIssue["status"]) => string,
) {
  const { t } = useTranslation("issue");
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
  const today = useWorkspaceToday();

  return ({ column, active }: { column?: DisplayGroup; active: boolean }) =>
    helper.columns([
      helper.column("title", {
        listSlot: "title",
        header: t("field.title"),
        size: 270,
        render: (props, { row }) => (
          <div {...props}>
            <IssueTitle issue={row.original} />
          </div>
        ),
      }),
      helper.column("status", {
        header: t("common:field.status"),
        size: 86,
        getValue: (issue) => statusName(issue.status),
      }),
      helper.column("labelColumn", {
        field: null,
        header: column?.name ?? "",
        size: 160,
        hidden: !column,
        render: (props, { row }) => (
          <div {...props}>
            {column && <LabelCell row={row.original} column={column} />}
          </div>
        ),
      }),
      helper.column("assignee", {
        field: "assignee.name",
        header: t("assignee"),
        size: 84,
      }),
      helper.column("estimate", {
        header: t("common:field.estimate"),
        size: 92,
        hidden: !estimation.enabled,
        getValue: (issue) => estimation.label(issue.estimate),
      }),
      helper.column("cycle", {
        header: t("cycle:field"),
        size: 92,
        hidden: !ability.can("read", "Cycle"),
        getValue: (issue) =>
          issue.cycle && t("cycle:number", { number: issue.cycle.number }),
      }),
      helper.column("dueDate", {
        header: t("common:field.due_date"),
        size: 122,
        render: (props, { row: { original: issue } }) => (
          <span {...props}>
            {issue.dueDate && (
              <WorkspaceDate
                value={issue.dueDate}
                overdue={
                  active &&
                  issue.dueDate < today &&
                  !["CANCELED", "COMPLETED", "DUPLICATE"].includes(
                    issue.status.type,
                  )
                }
              />
            )}
          </span>
        ),
      }),
      helper.column("project", {
        header: t("project:field"),
        size: 116,
        render: (
          props,
          {
            row: {
              original: { project },
            },
          },
        ) => (
          <span {...props}>
            {project && (
              <Link
                className="wrap-anywhere hover:underline"
                to="/workspaces/$workspaceSlug/projects/$projectId"
                params={{
                  workspaceSlug: workspace.slug,
                  projectId: project.id,
                }}
              >
                {project.name}
              </Link>
            )}
          </span>
        ),
      }),
    ]);
}
