import { useMutation, useQuery } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Link } from "@/components/link";
import { alertDialog } from "@/components/thread-ui/alert-dialog";
import { Button } from "@/components/thread-ui/button";
import { Page } from "@/components/thread-ui/page";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout";
import { FormLayout, FormLayoutItem } from "@/components/thread-ui/form-layout";
import { Input } from "@/components/thread-ui/input";
import { Select } from "@/components/thread-ui/select";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import { useAbility } from "@/contexts/ability-context";
import { graphql } from "@/gql";
import { WorkspaceDate } from "../components/workspace-date";
import { WorkspaceDateField } from "../components/workspace-date-field";
import { useWorkspaceToday } from "../hooks/use-workspace-today";
import { CustomFieldInputs } from "../components/custom-field-inputs";
import { useCustomFieldForm } from "../hooks/use-custom-field-form";
import {
  priorityFromSelection,
  unsetPriority,
  usePriorityOptions,
} from "../hooks/use-priority-options";
import { MarkdownField } from "../components/markdown-field";
import {
  formValue,
  useFormRequest,
  workspaceRequest,
} from "../components/workspace-form";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import { CycleSelect } from "../cycles/cycle-select";
import { IssueAssigneeSelect } from "./components/issue-assignee-select";
import { IssueListFilters } from "./components/issue-list-filters";
import { IssueParentSelect } from "./components/issue-parent-select";
import { useIssueStatusName } from "./components/use-issue-status-name";
import type { IssueFilterState } from "./components/issue-list-filters";
import type { IssueMoveInput, WorkspaceIssueListQuery } from "@/gql/graphql";

const workspaceIssueStatusesQuery = graphql(`
  query IssueWorkspaceIssueStatuses {
    selectedWorkspace {
      id
      issueStatuses(first: 100) {
        edges {
          node {
            id
            type
            name
          }
        }
      }
    }
  }
`);

const issuesQuery = graphql(`
  query WorkspaceIssueList(
    $after: String
    $orderBy: IssueOrder!
    $withCycles: Boolean!
    $includeArchived: Boolean!
    $includeTrashed: Boolean!
    $filter: IssueFilter
    $query: String
  ) {
    issues(
      includeArchived: $includeArchived
      includeTrashed: $includeTrashed
      filter: $filter
      query: $query
      first: 30
      after: $after
      orderBy: $orderBy
    ) {
      edges {
        node {
          id
          number
          title
          description
          dueDate
          estimate
          startedAt
          completedAt
          canceledAt
          assignee {
            id
            name
          }
          status {
            id
            type
            name
          }
          priority
          cycle @include(if: $withCycles) {
            id
            number
          }
          parent {
            id
            number
            title
          }
          project {
            id
            name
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
const issuesCountQuery = graphql(`
  query WorkspaceIssueCount(
    $includeArchived: Boolean!
    $includeTrashed: Boolean!
    $filter: IssueFilter
    $query: String
  ) {
    issuesCount(
      includeArchived: $includeArchived
      includeTrashed: $includeTrashed
      filter: $filter
      query: $query
    ) {
      count
      precision
    }
  }
`);

const issueCreateMutation = graphql(`
  mutation IssueCreate($input: IssueCreateInput!) {
    issueCreate(input: $input) {
      id
    }
  }
`);
const issueUpdateMutation = graphql(`
  mutation IssueUpdate($id: ID!, $input: IssueUpdateInput!) {
    issueUpdate(id: $id, input: $input) {
      id
    }
  }
`);
const issueArchiveMutation = graphql(`
  mutation IssueArchive($id: ID!) {
    issueArchive(id: $id) {
      id
    }
  }
`);
const issueMoveMutation = graphql(`
  mutation IssueMove($id: ID!, $input: IssueMoveInput!) {
    issueMove(id: $id, input: $input) {
      id
    }
  }
`);
const issueUnarchiveMutation = graphql(`
  mutation IssueUnarchive($id: ID!) {
    issueUnarchive(id: $id) {
      id
    }
  }
`);
const issueDeleteMutation = graphql(`
  mutation IssueDelete($id: ID!) {
    issueDelete(id: $id)
  }
`);
const projectChoicesQuery = graphql(`
  query IssueProjectChoices($after: String) {
    projects(first: 30, after: $after) {
      edges {
        node {
          id
          name
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`);

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/issues/",
)({
  component: IssuesPage,
});

function IssuesPage() {
  const { t } = useTranslation("issue");
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();

  return (
    <Page title={t("title")}>
      <PageLayout>
        <PageLayoutSection>
          {ability.can("read", "Issue") ? (
            <WorkspaceIssues
              key={workspace.id}
              workspaceSelector={workspace.slug}
            />
          ) : (
            <p>{t("read_denied")}</p>
          )}
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}

type ListedIssue = WorkspaceIssueListQuery["issues"]["edges"][number]["node"];
type IssueView = "ACTIVE" | "ARCHIVED" | "DELETED";
type IssueSortField =
  | "NUMBER"
  | "POSITION"
  | "PRIORITY"
  | "ESTIMATE"
  | "DUE_DATE"
  | "UPDATED_AT"
  | "CREATED_AT";

const emptyFilterState: IssueFilterState = {
  statusId: null,
  cycle: null,
  priority: null,
  assignee: null,
  project: null,
  label: null,
};

const sortDirections: Record<IssueSortField, "ASC" | "DESC"> = {
  NUMBER: "DESC",
  POSITION: "ASC",
  PRIORITY: "ASC",
  ESTIMATE: "DESC",
  DUE_DATE: "ASC",
  UPDATED_AT: "DESC",
  CREATED_AT: "DESC",
};

const issueViewFilters = {
  ACTIVE: null,
  ARCHIVED: { archived_at: { $ne: null } },
  DELETED: { trashed_at: { $ne: null } },
};

function WorkspaceIssues({ workspaceSelector }: { workspaceSelector: string }) {
  const { t, i18n } = useTranslation("issue");
  const today = useWorkspaceToday();
  const statusName = useIssueStatusName();
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
  const [editing, setEditing] = useState<ListedIssue | null>();
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [view, setView] = useState<IssueView>("ACTIVE");
  const [search, setSearch] = useState("");
  const [filterState, setFilterState] =
    useState<IssueFilterState>(emptyFilterState);
  const [sort, setSort] = useState<IssueSortField>("NUMBER");
  const [draggingIssue, setDraggingIssue] = useState<string>();
  const [actionPending, setActionPending] = useState(false);
  const [actionFailed, setActionFailed] = useState(false);
  const request = workspaceRequest(workspaceSelector);
  const workspaceIssueStatuses = useQuery(workspaceIssueStatusesQuery, {
    context: request,
    fetchPolicy: "no-cache",
  });
  const mergedFilter: Record<string, unknown> = {
    ...(issueViewFilters[view] ?? {}),
    ...(filterState.statusId !== null && {
      status_id: { $eq: filterState.statusId },
    }),
    ...(filterState.priority !== null && {
      priority: { $eq: priorityFromSelection(filterState.priority) },
    }),
    ...(filterState.assignee !== null && {
      assignee_id: {
        $eq:
          filterState.assignee === "unassigned" ? null : filterState.assignee,
      },
    }),
    ...(filterState.cycle !== null && {
      cycle_id: {
        $eq: filterState.cycle === "none" ? null : filterState.cycle,
      },
    }),
    ...(filterState.project !== null && {
      project_id: {
        $eq: filterState.project === "none" ? null : filterState.project,
      },
    }),
    ...(filterState.label !== null && {
      label_id: {
        $eq: filterState.label === "none" ? null : filterState.label,
      },
    }),
  };
  const filters = {
    includeArchived: view === "ARCHIVED",
    includeTrashed: view === "DELETED",
    filter: Object.keys(mergedFilter).length > 0 ? mergedFilter : null,
    query: search || null,
  };
  const { data, loading, error, refetch } = useQuery(issuesQuery, {
    variables: {
      ...filters,
      after: cursors.at(-1),
      withCycles: ability.can("read", "Cycle"),
      orderBy: { field: sort, direction: sortDirections[sort] },
    },
    context: request,
    fetchPolicy: "no-cache",
  });
  const { data: countData, refetch: refetchCount } = useQuery(
    issuesCountQuery,
    {
      variables: filters,
      context: request,
      fetchPolicy: "no-cache",
    },
  );
  const count = countData?.issuesCount;
  const formattedCount =
    count && new Intl.NumberFormat(i18n.resolvedLanguage).format(count.count);
  const [issueArchive] = useMutation(issueArchiveMutation, {
    context: request,
  });
  const [issueUnarchive] = useMutation(issueUnarchiveMutation, {
    context: request,
  });
  const [issueMove] = useMutation(issueMoveMutation, { context: request });
  const [issueDelete] = useMutation(issueDeleteMutation, { context: request });
  const canUpdate = ability.can("update", "Issue");
  const canDelete = ability.can("delete", "Issue");
  const canReorder = canUpdate && sort === "POSITION" && view === "ACTIVE";
  const viewOptions = [
    { value: "ACTIVE", label: t("active_issues") },
    { value: "ARCHIVED", label: t("archived_issues") },
    { value: "DELETED", label: t("deleted_issues") },
  ] satisfies Array<{ value: IssueView; label: string }>;

  async function runAction(action: () => Promise<unknown>) {
    setActionPending(true);
    setActionFailed(false);
    try {
      await action();
      setEditing(undefined);
      setCursors([null]);
      await Promise.all([refetch({ after: null }), refetchCount()]);
    } catch {
      setActionFailed(true);
    } finally {
      setActionPending(false);
    }
  }

  async function reorderIssue(id: string, input: IssueMoveInput) {
    setActionPending(true);
    setActionFailed(false);
    try {
      await issueMove({ variables: { id, input } });
      await refetch();
    } catch {
      setActionFailed(true);
    } finally {
      setActionPending(false);
    }
  }

  async function confirmDelete(issue: ListedIssue) {
    const confirmed = await alertDialog({
      title: t("delete_issue_title", { identifier: `#${issue.number}` }),
      description: t("delete_issue_description"),
      variant: "destructive",
      confirmText: t("delete_issue"),
      cancelText: t("cancel"),
    });
    if (confirmed) {
      await runAction(() => issueDelete({ variables: { id: issue.id } }));
    }
  }

  const statuses =
    workspaceIssueStatuses.data?.selectedWorkspace?.issueStatuses.edges.map(
      ({ node }) => node,
    ) ?? [];
  const statusOptions = statuses.map((status) => ({
    value: status.id,
    label: statusName(status),
  }));
  const defaultStatusId = statuses.find(({ type }) => type === "UNSTARTED")?.id;
  const page = data?.issues;

  return (
    <section aria-label={t("title")} className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <Select<IssueView>
          label={t("issue_view")}
          className="w-auto min-w-40"
          items={viewOptions}
          value={view}
          disabled={actionPending}
          onValueChange={(value) => {
            if (value && value !== view) {
              setView(value);
              setCursors([null]);
              setEditing(undefined);
              setActionFailed(false);
            }
          }}
        />
        <Select<IssueSortField>
          aria-label={t("sort_issues")}
          className="w-auto min-w-40"
          items={[
            { value: "NUMBER", label: t("sort_by_number") },
            { value: "POSITION", label: t("sort_manually") },
            { value: "PRIORITY", label: t("sort_by_priority") },
            { value: "ESTIMATE", label: t("sort_by_estimate") },
            { value: "DUE_DATE", label: t("sort_by_due_date") },
            { value: "UPDATED_AT", label: t("sort_by_updated_at") },
            { value: "CREATED_AT", label: t("sort_by_created_at") },
          ]}
          value={sort}
          disabled={actionPending}
          onValueChange={(value) => {
            if (value && value !== sort) {
              setSort(value);
              setCursors([null]);
            }
          }}
        />
        {view === "ACTIVE" && ability.can("create", "Issue") && (
          <Button
            disabled={statusOptions.length === 0}
            onClick={() => setEditing(null)}
          >
            {t("new_issue")}
          </Button>
        )}
      </div>
      <IssueListFilters
        search={search}
        filters={filterState}
        statusOptions={statusOptions}
        onSearch={(value) => {
          setSearch(value);
          setCursors([null]);
        }}
        onFiltersChange={(next) => {
          setFilterState(next);
          setCursors([null]);
        }}
        onClear={() => {
          setSearch("");
          setFilterState(emptyFilterState);
          setCursors([null]);
        }}
      />
      {workspaceIssueStatuses.error && (
        <div role="alert" className="space-y-2">
          <p>{t("load_failed")}</p>
          <Button
            variant="outline"
            onClick={() =>
              void workspaceIssueStatuses.refetch().catch(() => undefined)
            }
          >
            {t("retry")}
          </Button>
        </div>
      )}
      {count && (
        <p className="text-muted-foreground text-sm" aria-live="polite">
          {count.precision === "AT_LEAST"
            ? t("result_count_at_least", { formatted: formattedCount })
            : t("result_count", {
                count: count.count,
                formatted: formattedCount,
              })}
        </p>
      )}
      {actionFailed && <p role="alert">{t("issue_action_failed")}</p>}
      {editing !== undefined && (
        <IssueEditor
          key={editing?.id ?? "new"}
          issue={editing}
          workspaceSelector={workspaceSelector}
          statusOptions={statusOptions}
          defaultStatusId={defaultStatusId}
          onClose={() => setEditing(undefined)}
          onSaved={async () => {
            setEditing(undefined);
            await Promise.all([refetch(), refetchCount()]);
          }}
        />
      )}
      {loading ? (
        <p role="status">{t("loading")}</p>
      ) : error ? (
        <div role="alert" className="space-y-2">
          <p>{t("load_failed")}</p>
          <Button
            variant="outline"
            onClick={() => void refetch().catch(() => undefined)}
          >
            {t("retry")}
          </Button>
        </div>
      ) : (
        page && (
          <>
            {page.edges.length === 0 ? (
              <p>{t("empty")}</p>
            ) : (
              <ul className="divide-y rounded-md border">
                {page.edges.map(({ node }, index) => (
                  <li
                    key={node.id}
                    className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 text-sm"
                    onDragOver={(event) => {
                      if (
                        canReorder &&
                        !actionPending &&
                        draggingIssue &&
                        draggingIssue !== node.id
                      ) {
                        event.preventDefault();
                        event.dataTransfer.dropEffect = "move";
                      }
                    }}
                    onDrop={(event) => {
                      if (
                        !canReorder ||
                        actionPending ||
                        !draggingIssue ||
                        draggingIssue === node.id
                      ) {
                        return;
                      }
                      event.preventDefault();
                      const row = event.currentTarget.getBoundingClientRect();
                      const before = event.clientY < row.top + row.height / 2;
                      setDraggingIssue(undefined);
                      void reorderIssue(
                        draggingIssue,
                        before ? { beforeId: node.id } : { afterId: node.id },
                      );
                    }}
                  >
                    {canReorder && page.edges.length > 1 && (
                      <span
                        draggable={!actionPending}
                        className="cursor-grab active:cursor-grabbing"
                        title={t("drag_issue_to_reorder")}
                        onDragStart={(event) => {
                          event.dataTransfer.effectAllowed = "move";
                          event.dataTransfer.setData("text/plain", node.id);
                          setDraggingIssue(node.id);
                        }}
                        onDragEnd={() => setDraggingIssue(undefined)}
                      >
                        <GripVertical
                          className="text-muted-foreground size-4"
                          aria-hidden
                        />
                      </span>
                    )}
                    <span className="text-muted-foreground">
                      #{node.number}
                    </span>
                    <Link
                      className="min-w-0 flex-1 wrap-break-word hover:underline"
                      to="/workspaces/$workspaceSlug/issues/$issueId"
                      params={{
                        workspaceSlug: workspace.slug,
                        issueId: node.id,
                      }}
                    >
                      {node.title}
                    </Link>
                    <span className="text-muted-foreground">
                      {statusName(node.status)}
                    </span>
                    {node.estimate != null && (
                      <span className="text-muted-foreground">
                        {t("estimate_points", { count: node.estimate })}
                      </span>
                    )}
                    {node.parent && (
                      <Link
                        className="text-muted-foreground text-xs underline"
                        to="/workspaces/$workspaceSlug/issues/$issueId"
                        params={{
                          workspaceSlug: workspace.slug,
                          issueId: node.parent.id,
                        }}
                      >
                        {t("parent_badge", {
                          identifier: `#${node.parent.number}`,
                        })}
                      </Link>
                    )}
                    {node.cycle && (
                      <span className="text-muted-foreground">
                        {t("cycle:number", { number: node.cycle.number })}
                      </span>
                    )}
                    {node.assignee && <span>{node.assignee.name}</span>}
                    {node.dueDate && (
                      <WorkspaceDate
                        value={node.dueDate}
                        overdue={
                          view === "ACTIVE" &&
                          node.dueDate < today &&
                          !["CANCELED", "COMPLETED", "DUPLICATE"].includes(
                            node.status.type,
                          )
                        }
                      />
                    )}
                    {node.project && (
                      <Link
                        className="text-sm underline"
                        to="/workspaces/$workspaceSlug/projects/$projectId"
                        params={{
                          workspaceSlug: workspace.slug,
                          projectId: node.project.id,
                        }}
                      >
                        {node.project.name}
                      </Link>
                    )}
                    {canReorder && page.edges.length > 1 && (
                      <div className="flex">
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          disabled={actionPending || index === 0}
                          aria-label={t("move_issue_up", {
                            identifier: `#${node.number}`,
                          })}
                          onClick={() =>
                            void reorderIssue(node.id, {
                              beforeId: page.edges[index - 1].node.id,
                            })
                          }
                        >
                          <ArrowUp aria-hidden />
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          disabled={
                            actionPending || index === page.edges.length - 1
                          }
                          aria-label={t("move_issue_down", {
                            identifier: `#${node.number}`,
                          })}
                          onClick={() =>
                            void reorderIssue(node.id, {
                              afterId: page.edges[index + 1].node.id,
                            })
                          }
                        >
                          <ArrowDown aria-hidden />
                        </Button>
                      </div>
                    )}
                    {view === "ACTIVE" &&
                      canUpdate &&
                      statusOptions.length > 0 && (
                        <Button
                          variant="ghost"
                          onClick={() => setEditing(node)}
                          aria-label={t("edit_named_issue", {
                            identifier: `#${node.number}`,
                          })}
                        >
                          {t("edit")}
                        </Button>
                      )}
                    {view === "ACTIVE" && canUpdate && (
                      <Button
                        variant="ghost"
                        disabled={actionPending}
                        onClick={() =>
                          void runAction(() =>
                            issueArchive({ variables: { id: node.id } }),
                          )
                        }
                      >
                        {t("archive_issue")}
                      </Button>
                    )}
                    {view !== "ACTIVE" && canUpdate && (
                      <Button
                        variant="ghost"
                        disabled={actionPending}
                        onClick={() =>
                          void runAction(() =>
                            issueUnarchive({ variables: { id: node.id } }),
                          )
                        }
                      >
                        {t("restore_issue")}
                      </Button>
                    )}
                    {view !== "DELETED" && canDelete && (
                      <Button
                        variant="ghost"
                        disabled={actionPending}
                        onClick={() => void confirmDelete(node)}
                      >
                        {t("delete_issue")}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <div className="flex gap-2">
              {cursors.length > 1 && (
                <Button
                  variant="outline"
                  onClick={() =>
                    setCursors((previous) => previous.slice(0, -1))
                  }
                >
                  {t("previous")}
                </Button>
              )}
              {page.pageInfo.hasNextPage && page.pageInfo.endCursor && (
                <Button
                  variant="outline"
                  onClick={() =>
                    setCursors((previous) => [
                      ...previous,
                      page.pageInfo.endCursor ?? null,
                    ])
                  }
                >
                  {t("next")}
                </Button>
              )}
            </div>
          </>
        )
      )}
    </section>
  );
}

function IssueEditor({
  issue,
  workspaceSelector,
  statusOptions,
  defaultStatusId,
  onClose,
  onSaved,
}: {
  issue: ListedIssue | null;
  workspaceSelector: string;
  statusOptions: Array<{ value: string; label: string }>;
  defaultStatusId: string | undefined;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { t } = useTranslation(["issue", "project"]);
  const { pending, failed, submit } = useFormRequest();
  const ability = useAbility();
  const [uploading, setUploading] = useState(false);
  const request = workspaceRequest(workspaceSelector);
  const fields = useCustomFieldForm(workspaceSelector, "ISSUE", !!issue);
  const [issueCreate] = useMutation(issueCreateMutation, { context: request });
  const [issueUpdate] = useMutation(issueUpdateMutation, { context: request });
  const [cycleId, setCycleId] = useState<string | null>();
  const [projectId, setProjectId] = useState(issue?.project?.id ?? "");
  const [parentId, setParentId] = useState<string | null>();
  const [assigneeId, setAssigneeId] = useState<string | null>();
  const [projectLoadFailed, setProjectLoadFailed] = useState(false);
  const projects = useQuery(projectChoicesQuery, {
    context: request,
    fetchPolicy: "no-cache",
  });
  const projectPage = projects.data?.projects;
  const projectOptions = [
    { value: "none", label: t("project:no_project") },
    ...(projectPage?.edges.map(({ node }) => ({
      value: node.id,
      label: node.name,
    })) ?? []),
  ];
  if (
    issue?.project &&
    !projectOptions.some(({ value }) => value === issue.project?.id)
  ) {
    projectOptions.push({ value: issue.project.id, label: issue.project.name });
  }

  async function loadMoreProjects(after: string) {
    setProjectLoadFailed(false);
    try {
      await projects.fetchMore({
        variables: { after },
        updateQuery: (previous, { fetchMoreResult }) => ({
          projects: {
            ...fetchMoreResult.projects,
            edges: [
              ...previous.projects.edges,
              ...fetchMoreResult.projects.edges,
            ],
          },
        }),
      });
    } catch {
      setProjectLoadFailed(true);
    }
  }
  const priority = usePriorityOptions();

  return (
    <form
      className="rounded-md border p-4"
      onSubmit={(event) => {
        if (uploading || !fields.ready) {
          event.preventDefault();
          return;
        }
        void submit(event, async (values) => {
          const rawEstimate = formValue(values, "estimate").trim();
          const estimate = rawEstimate === "" ? null : Number(rawEstimate);
          const input = {
            title: formValue(values, "title"),
            description: formValue(values, "description") || null,
            statusId: formValue(values, "statusId"),
            projectId: projectId || null,
            cycleId,
            parentId: issue ? parentId : (parentId ?? null),
            assigneeId,
            estimate,
            dueDate: formValue(values, "dueDate") || null,
            priority: priorityFromSelection(formValue(values, "priority")),
          };
          if (issue) await issueUpdate({ variables: { id: issue.id, input } });
          else {
            const customFields = fields.validateAndCollectValues(values);
            if (!customFields) return;
            await issueCreate({
              variables: { input: { ...input, customFields } },
            });
          }
          await onSaved();
        });
      }}
    >
      <FieldSet disabled={pending}>
        <FieldLegend>{issue ? `#${issue.number}` : t("new_issue")}</FieldLegend>
        <FormLayout>
          <FormLayoutItem>
            <Input
              label={t("issue_title")}
              name="title"
              required
              maxLength={240}
              defaultValue={issue?.title}
            />
          </FormLayoutItem>
          <FormLayoutItem>
            <MarkdownField
              label={t("description")}
              name="description"
              initialValue={issue?.description ?? ""}
              canUpload={ability.can("create", "WorkspaceFile")}
              onUploading={setUploading}
            />
          </FormLayoutItem>
          <FormLayoutItem span="1/2">
            <Select<string>
              label={t("status")}
              name="statusId"
              disabled={pending}
              defaultValue={
                issue?.status.id ?? defaultStatusId ?? statusOptions[0]?.value
              }
              items={statusOptions}
            />
          </FormLayoutItem>
          <FormLayoutItem span="1/2">
            <Select<string>
              label={priority.label}
              name="priority"
              disabled={pending}
              defaultValue={String(issue?.priority ?? unsetPriority)}
              items={priority.options}
            />
          </FormLayoutItem>
          {ability.can("read", "WorkspaceMember") && (
            <FormLayoutItem span="1/2">
              <IssueAssigneeSelect
                assignee={issue?.assignee}
                onChange={setAssigneeId}
              />
            </FormLayoutItem>
          )}
          <FormLayoutItem span="1/2">
            <Input
              label={t("estimate")}
              name="estimate"
              type="number"
              min={1}
              max={100}
              step={1}
              inputMode="numeric"
              defaultValue={
                issue?.estimate == null ? "" : String(issue.estimate)
              }
            />
          </FormLayoutItem>
          <FormLayoutItem span="1/2">
            <WorkspaceDateField
              label={t("due_date")}
              name="dueDate"
              initialValue={issue?.dueDate}
            />
          </FormLayoutItem>
          <FormLayoutItem>
            <Select<string>
              label={t("project:field")}
              value={projectId || "none"}
              onValueChange={(value) =>
                setProjectId(value === "none" ? "" : (value ?? ""))
              }
              disabled={pending || projects.loading}
              items={projectOptions}
            />
            {(projects.error || projectLoadFailed) && (
              <p role="alert">{t("project:load_failed")}</p>
            )}
            {projectPage?.pageInfo.hasNextPage &&
              projectPage.pageInfo.endCursor && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={pending || projects.loading}
                  onClick={() => {
                    const after = projectPage.pageInfo.endCursor;
                    if (after) void loadMoreProjects(after);
                  }}
                >
                  {t("project:load_more")}
                </Button>
              )}
          </FormLayoutItem>
          {ability.can("read", "Cycle") && (
            <FormLayoutItem>
              <CycleSelect
                current={issue?.cycle}
                value={cycleId}
                onChange={setCycleId}
                disabled={pending}
              />
            </FormLayoutItem>
          )}
          <FormLayoutItem>
            <IssueParentSelect
              currentIssueId={issue?.id}
              parent={issue?.parent}
              disabled={pending}
              onChange={setParentId}
            />
          </FormLayoutItem>
          {!issue && <CustomFieldInputs fields={fields} />}
          <FormLayoutItem>
            {failed && <p role="alert">{t("save_failed")}</p>}
            <div className="flex gap-2">
              <Button type="submit" disabled={uploading || !fields.ready}>
                {t("save")}
              </Button>
              <Button type="button" variant="outline" onClick={onClose}>
                {t("cancel")}
              </Button>
            </div>
          </FormLayoutItem>
        </FormLayout>
      </FieldSet>
    </form>
  );
}
