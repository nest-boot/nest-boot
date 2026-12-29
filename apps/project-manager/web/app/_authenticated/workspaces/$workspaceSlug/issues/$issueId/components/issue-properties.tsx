import { ArrowUpRight, Gauge } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@/components/link.js";
import { QueryReadError } from "@/components/query-feedback.js";
import { useAbility } from "@/contexts/ability-context.js";
import {
  PropertyRow,
  PropertySelect,
} from "@/components/thread-ui/property-list/index.js";
import { IssueStatusLabel } from "../../components/issue-status-label.js";
import { issueStatusOption } from "../../../components/status-icon.js";
import {
  PriorityRow,
  PrioritySelect,
} from "../../../components/priority-property.js";
import { WorkspaceDate } from "../../../components/workspace-date.js";
import { WorkspaceDateChip } from "../../../components/workspace-date-field.js";
import { useSelectedWorkspaceContext } from "../../../contexts/selected-workspace-context.js";
import { CycleSelect } from "../../../cycles/cycle-select.js";
import {
  priorityFromSelection,
  unsetPriority,
} from "../../../hooks/use-priority-options.js";
import { useWorkspaceToday } from "../../../hooks/use-workspace-today.js";
import {
  WorkspaceMemberName,
  WorkspaceMemberSelect,
} from "../../../components/workspace-member-select.js";
import { IssueParentSelect } from "../../components/issue-parent-select.js";
import { IssueProjectSelect } from "../../components/issue-project-select.js";
import { useIssueStatusOptions } from "../../components/use-issue-status-options.js";
import type { useEstimation } from "../../components/use-estimation.js";
import type { IssueDetailsQuery } from "@/gql/graphql.js";
import type { useIssueForm } from "./use-issue-form.js";

export function IssueProperties({
  issue,
  editor,
  estimation,
  dateTimeFormat,
}: {
  issue: IssueDetailsQuery["issue"];
  editor: ReturnType<typeof useIssueForm> | null;
  estimation: ReturnType<typeof useEstimation>;
  dateTimeFormat: Intl.DateTimeFormat;
}) {
  const { t } = useTranslation("issue");
  const workspace = useSelectedWorkspaceContext();
  const workspaceSlug = workspace.slug;
  const ability = useAbility();
  const today = useWorkspaceToday();
  const [statusQuery, setStatusQuery] = useState("");
  const { statusOptions: matches, workspaceIssueStatuses: results } =
    useIssueStatusOptions(workspaceSlug, !editor || !statusQuery, statusQuery);
  // The connection indexes stored names. Also match translated workflow defaults.
  const matchingIds = new Set(matches.map(({ value }) => value));
  const statusItems = statusQuery
    ? editor?.options.filter(
        ({ value, name, label }) =>
          matchingIds.has(value) ||
          (label !== name &&
            label
              .toLocaleLowerCase()
              .includes(statusQuery.toLocaleLowerCase())),
      )
    : editor?.options;
  const values = editor?.values;
  const pending = editor?.form.pending ?? false;
  const priorityValue = String(
    (values ? values.priority : issue.priority) ?? unsetPriority,
  );
  const estimate = values ? values.estimate : issue.estimate;
  const choices = estimation.settings?.issueEstimationScale ?? [];
  const outside = estimate !== null && !choices.includes(estimate);
  const levels = outside ? [estimate, ...choices] : choices;
  const due = values ? values.dueDate : issue.dueDate;
  const overdue =
    !!due &&
    !issue.archivedAt &&
    !issue.trashedAt &&
    due < today &&
    !["CANCELED", "COMPLETED", "DUPLICATE"].includes(
      editor?.statusType ?? issue.status.type,
    );
  const dueLabel = t("common:field.due_date");
  const duplicate = issue.duplicateRelations.edges[0]?.node.relatedIssue;
  const issueLink = (target: NonNullable<typeof issue.parent>) => {
    const label = `#${target.number} · ${target.title}`;
    return (
      <Link
        className="hover:text-foreground underline"
        to="/workspaces/$workspaceSlug/issues/$issueId"
        params={{ workspaceSlug, issueId: target.id }}
        aria-label={label}
        title={label}
      >
        {label}
      </Link>
    );
  };
  const project = issue.project;
  const projectLink = project && (
    <Link
      className="hover:text-foreground underline"
      to="/workspaces/$workspaceSlug/projects/$projectId"
      params={{ workspaceSlug, projectId: project.id }}
      aria-label={project.name}
      title={project.name}
    >
      {editor ? <ArrowUpRight className="size-4" /> : project.name}
    </Link>
  );

  return (
    <>
      {editor && editor.options.length ? (
        <PropertySelect
          variant="chip"
          search={{
            query: statusQuery,
            onQueryChange: setStatusQuery,
            loading: results.loading,
            error: results.error ? t("common:query.failed") : undefined,
          }}
          label={t("common:field.status")}
          items={(statusItems ?? []).map(issueStatusOption)}
          disabled={pending}
          value={editor.values.statusId}
          onValueChange={(id) => {
            if (id) editor.change({ statusId: id });
          }}
        />
      ) : (
        <PropertyRow label={t("common:field.status")}>
          <IssueStatusLabel status={issue.status} />
        </PropertyRow>
      )}
      {editor?.workspaceIssueStatuses.error && (
        <QueryReadError retry={editor.workspaceIssueStatuses.refetch} />
      )}
      {editor ? (
        <PrioritySelect
          disabled={pending}
          value={priorityValue}
          onValueChange={(value) =>
            editor.change({ priority: priorityFromSelection(value) })
          }
        />
      ) : (
        <PriorityRow value={issue.priority} />
      )}
      {editor?.missingPriority && (
        <p className="text-destructive" role="alert">
          {t("triage.priority_required")}
        </p>
      )}
      {editor && ability.can("read", "WorkspaceMember") ? (
        <WorkspaceMemberSelect
          label={t("assignee")}
          emptyLabel={t("unassigned")}
          initialMember={issue.assignee}
          disabled={pending}
          value={editor.values.assigneeId}
          onChange={(assigneeId) => editor.change({ assigneeId })}
        />
      ) : (
        <PropertyRow label={t("assignee")}>
          {issue.assignee ? (
            <WorkspaceMemberName member={issue.assignee} />
          ) : (
            t("unassigned")
          )}
        </PropertyRow>
      )}
      {estimation.enabled &&
        (editor ? (
          <PropertySelect
            variant="chip"
            icon={<Gauge aria-hidden />}
            emptyValue="none"
            label={t("common:field.estimate")}
            disabled={pending}
            items={[
              { value: "none", label: estimation.label(null) },
              ...levels.map((value) => ({
                value: String(value),
                label: estimation.label(value),
              })),
            ]}
            value={String(estimate ?? "none")}
            onValueChange={(value) =>
              editor.change({
                estimate: value === "none" || !value ? null : Number(value),
              })
            }
          />
        ) : (
          <PropertyRow label={t("common:field.estimate")}>
            {estimation.label(estimate)}
          </PropertyRow>
        ))}
      {editor && outside && (
        <p className="text-muted-foreground text-xs">{t("estimate.rescale")}</p>
      )}
      {editor && estimation.error && <p role="alert">{t("estimate.error")}</p>}
      {editor ? (
        <WorkspaceDateChip
          label={dueLabel}
          name="dueDate"
          value={due ?? ""}
          overdue={overdue}
          disabled={pending}
          onValueChange={(value) => editor.change({ dueDate: value || null })}
        />
      ) : (
        due && (
          <PropertyRow label={dueLabel}>
            <WorkspaceDate value={due} overdue={overdue} />
          </PropertyRow>
        )
      )}
      {ability.can("read", "Project") &&
        (editor ? (
          <IssueProjectSelect
            variant="chip"
            project={project}
            value={editor.values.projectId}
            action={editor.values.projectId === project?.id && projectLink}
            onChange={(projectId) => editor.change({ projectId })}
            disabled={pending}
          />
        ) : (
          project && (
            <PropertyRow label={t("project:field")}>{projectLink}</PropertyRow>
          )
        ))}
      {editor &&
      ability.can("read", "Cycle") &&
      (workspace.workflowSettings?.cyclesEnabled || issue.cycle) ? (
        <CycleSelect
          variant="chip"
          status={editor.statusType}
          previousStatus={issue.status.type}
          current={issue.cycle}
          value={editor.values.cycleId}
          onChange={editor.assignCycle}
          disabled={pending}
        />
      ) : (
        issue.cycle && (
          <PropertyRow label={t("cycle:field")}>
            {t("cycle:number", { number: issue.cycle.number })}
          </PropertyRow>
        )
      )}
      {editor ? (
        <IssueParentSelect
          variant="chip"
          currentIssueId={issue.id}
          parent={issue.parent}
          disabled={pending}
          value={editor.values.parentId}
          onChange={(parentId) => editor.change({ parentId })}
        />
      ) : (
        issue.parent && (
          <PropertyRow label={t("parent.label")}>
            {issueLink(issue.parent)}
          </PropertyRow>
        )
      )}
      {duplicate && (
        <PropertyRow label={t("relation.duplicate_of")}>
          {issueLink(duplicate)}
        </PropertyRow>
      )}
      {(
        [
          [t("started_at"), issue.startedAt],
          [t("completed_at"), issue.completedAt],
          [t("canceled_at"), issue.canceledAt],
        ] as const
      ).map(
        ([label, time]) =>
          time && (
            <PropertyRow key={label} label={label}>
              <time dateTime={time}>
                {dateTimeFormat.format(new Date(time))}
              </time>
            </PropertyRow>
          ),
      )}
    </>
  );
}
