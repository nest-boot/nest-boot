import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";

import { Link } from "@/components/link.js";
import { Button } from "@/components/thread-ui/button/index.js";
import {
  DataTable,
  createDataTableColumnHelper,
} from "@/components/thread-ui/data-table/index.js";
import { ListEmpty } from "@/components/query-feedback.js";
import { useAbility } from "@/contexts/ability-context.js";
import { LabelCell } from "../../components/label-view.js";
import { WorkspaceDate } from "../../components/workspace-date.js";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context.js";
import { useWorkspaceToday } from "../../hooks/use-workspace-today.js";
import { IssueTitle } from "./issue-title.js";
import type { DisplayGroup } from "../../components/label-view.js";
import type { DataTableProps } from "@/components/thread-ui/data-table/index.js";
import type { IssueMoveInput } from "@/gql/graphql.js";
import type { ListedIssue } from "./use-issue-list.js";
import type { useEstimation } from "./use-estimation.js";

const helper = createDataTableColumnHelper<ListedIssue>();

type Props = Pick<DataTableProps<ListedIssue>, "rowActions" | "pagination"> & {
  issues: Array<ListedIssue>;
  column?: DisplayGroup;
  active: boolean;
  filtered: boolean;
  busy: boolean;
  estimation: ReturnType<typeof useEstimation>;
  statusName: (status: ListedIssue["status"]) => string;
  onMove?: (id: string, input: IssueMoveInput) => void;
};

export function IssueTable({
  issues,
  column,
  active,
  filtered,
  busy,
  estimation,
  statusName,
  onMove,
  rowActions,
  pagination,
}: Props) {
  const { t } = useTranslation("issue");
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
  const today = useWorkspaceToday();
  const dragging = useRef<string | null>(null);

  return (
    <DataTable
      data={issues}
      empty={<ListEmpty filtered={filtered} title={t("empty")} />}
      rowActions={rowActions}
      pagination={pagination}
      onRowDragOver={(event, row) => {
        if (busy || !onMove || !dragging.current || dragging.current === row.id)
          return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
      }}
      onRowDrop={(event, row) => {
        const id = dragging.current;
        if (busy || !onMove || !id || id === row.id) return;
        event.preventDefault();
        dragging.current = null;
        const bounds = event.currentTarget.getBoundingClientRect();
        onMove(
          id,
          event.clientY < bounds.top + bounds.height / 2
            ? { beforeId: row.id }
            : { afterId: row.id },
        );
      }}
      columns={helper.columns([
        helper.column("order", {
          listSlot: "secondary",
          field: null,
          size: 100,
          hidden: !onMove,
          render: (props, { row: { original: issue, index } }) => (
            <div {...props} className="flex items-center gap-1">
              <span
                draggable={!busy}
                className="cursor-grab active:cursor-grabbing"
                title={t("drag_issue_to_reorder")}
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", issue.id);
                  dragging.current = issue.id;
                }}
                onDragEnd={() => {
                  dragging.current = null;
                }}
              >
                <GripVertical
                  className="text-muted-foreground size-4"
                  aria-hidden
                />
              </span>
              <Button
                size="icon-sm"
                variant="ghost"
                disabled={busy || index === 0}
                aria-label={t("move_issue_up", {
                  identifier: `#${issue.number}`,
                })}
                onClick={() =>
                  onMove?.(issue.id, { beforeId: issues[index - 1].id })
                }
              >
                <ArrowUp aria-hidden />
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                disabled={busy || index === issues.length - 1}
                aria-label={t("move_issue_down", {
                  identifier: `#${issue.number}`,
                })}
                onClick={() =>
                  onMove?.(issue.id, { afterId: issues[index + 1].id })
                }
              >
                <ArrowDown aria-hidden />
              </Button>
            </div>
          ),
        }),
        helper.column("title", {
          listSlot: "primary",
          header: t("field.title"),
          size: 270,
          render: (props, { row }) => (
            <div {...props}>
              <IssueTitle issue={row.original} />
            </div>
          ),
        }),
        helper.column("status", {
          listSlot: "inline",
          header: t("common:field.status"),
          size: 86,
          getValue: (issue) => statusName(issue.status),
        }),
        helper.column("labelGroup", {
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
        helper.column("assignee.name", { header: t("assignee"), size: 84 }),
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
      ])}
    />
  );
}
