import { format } from "date-fns";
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
import { CustomFieldInputs } from "../components/custom-field-inputs";
import { useCustomFieldForm } from "../hooks/use-custom-field-form";
import { MarkdownField } from "../components/markdown-field";
import {
  formValue,
  useFormRequest,
  workspaceRequest,
} from "../components/workspace-form";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import { IssueAssigneeSelect } from "./components/issue-assignee-select";
import { IssueListFilters } from "./components/issue-list-filters";
import { useIssueStateName } from "./components/use-issue-state-name";
import type { IssueFilterState } from "./components/issue-list-filters";
import type { MoveIssueInput, WorkspaceIssueListQuery } from "@/gql/graphql";

const workspaceStatesQuery = graphql(`
  query IssueWorkspaceStates {
    selectedWorkspace {
      id
      states(first: 100) {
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
          dueAt
          estimate
          startedAt
          completedAt
          canceledAt
          assignee {
            id
            name
          }
          state {
            id
            type
            name
          }
          priority
          parent {
            id
            number
            title
          }
          subIssueSummary {
            total
            completed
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

const createIssueMutation = graphql(`
  mutation CreateIssue($input: CreateIssueInput!) {
    createIssue(input: $input) {
      id
    }
  }
`);
const updateIssueMutation = graphql(`
  mutation UpdateIssue($id: ID!, $input: UpdateIssueInput!) {
    updateIssue(id: $id, input: $input) {
      id
    }
  }
`);
const archiveIssueMutation = graphql(`
  mutation ArchiveIssue($id: ID!) {
    archiveIssue(id: $id) {
      id
    }
  }
`);
const moveIssueMutation = graphql(`
  mutation MoveIssue($id: ID!, $input: MoveIssueInput!) {
    moveIssue(id: $id, input: $input) {
      id
    }
  }
`);
const unarchiveIssueMutation = graphql(`
  mutation UnarchiveIssue($id: ID!) {
    unarchiveIssue(id: $id) {
      id
    }
  }
`);
const deleteIssueMutation = graphql(`
  mutation DeleteIssue($id: ID!) {
    deleteIssue(id: $id)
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
const parentChoicesQuery = graphql(`
  query IssueParentChoices($after: String) {
    issues(first: 30, after: $after) {
      edges {
        node {
          id
          number
          title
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
  | "DUE_AT"
  | "UPDATED_AT"
  | "CREATED_AT";

const emptyFilterState: IssueFilterState = {
  stateId: null,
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
  DUE_AT: "ASC",
  UPDATED_AT: "DESC",
  CREATED_AT: "DESC",
};

const issueViewFilters = {
  ACTIVE: null,
  ARCHIVED: { archivedAt: { $ne: null } },
  DELETED: { trashedAt: { $ne: null } },
};

function WorkspaceIssues({ workspaceSelector }: { workspaceSelector: string }) {
  const { t, i18n } = useTranslation("issue");
  const stateName = useIssueStateName();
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
  const workspaceStates = useQuery(workspaceStatesQuery, {
    context: request,
    fetchPolicy: "no-cache",
  });
  const mergedFilter: Record<string, unknown> = {
    ...(issueViewFilters[view] ?? {}),
    ...(filterState.stateId !== null && {
      stateId: { $eq: filterState.stateId },
    }),
    ...(filterState.priority !== null && {
      priority: { $eq: Number(filterState.priority) },
    }),
    ...(filterState.assignee !== null && {
      assigneeId: {
        $eq:
          filterState.assignee === "unassigned" ? null : filterState.assignee,
      },
    }),
    ...(filterState.project !== null && {
      projectId: {
        $eq: filterState.project === "none" ? null : filterState.project,
      },
    }),
    ...(filterState.label !== null && {
      labelId: {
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
  const [archiveIssue] = useMutation(archiveIssueMutation, {
    context: request,
  });
  const [unarchiveIssue] = useMutation(unarchiveIssueMutation, {
    context: request,
  });
  const [moveIssue] = useMutation(moveIssueMutation, { context: request });
  const [deleteIssue] = useMutation(deleteIssueMutation, { context: request });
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

  async function reorderIssue(id: string, input: MoveIssueInput) {
    setActionPending(true);
    setActionFailed(false);
    try {
      await moveIssue({ variables: { id, input } });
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
      await runAction(() => deleteIssue({ variables: { id: issue.id } }));
    }
  }

  const dateFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const states =
    workspaceStates.data?.selectedWorkspace?.states.edges.map(
      ({ node }) => node,
    ) ?? [];
  const stateOptions = states.map((state) => ({
    value: state.id,
    label: stateName(state),
  }));
  const defaultStateId = states.find(({ type }) => type === "UNSTARTED")?.id;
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
            { value: "DUE_AT", label: t("sort_by_due_at") },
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
            disabled={stateOptions.length === 0}
            onClick={() => setEditing(null)}
          >
            {t("new_issue")}
          </Button>
        )}
      </div>
      <IssueListFilters
        search={search}
        filters={filterState}
        stateOptions={stateOptions}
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
      {workspaceStates.error && (
        <div role="alert" className="space-y-2">
          <p>{t("load_failed")}</p>
          <Button
            variant="outline"
            onClick={() =>
              void workspaceStates.refetch().catch(() => undefined)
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
          stateOptions={stateOptions}
          defaultStateId={defaultStateId}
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
                      {stateName(node.state)}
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
                    {node.subIssueSummary.total > 0 && (
                      <span className="text-muted-foreground text-xs">
                        {t("sub_issue_progress", {
                          completed: node.subIssueSummary.completed,
                          total: node.subIssueSummary.total,
                        })}
                      </span>
                    )}
                    {node.assignee && <span>{node.assignee.name}</span>}
                    {node.dueAt && (
                      <time
                        className="text-muted-foreground"
                        dateTime={node.dueAt}
                      >
                        {dateFormat.format(new Date(node.dueAt))}
                      </time>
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
                      stateOptions.length > 0 && (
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
                            archiveIssue({ variables: { id: node.id } }),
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
                            unarchiveIssue({ variables: { id: node.id } }),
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
  stateOptions,
  defaultStateId,
  onClose,
  onSaved,
}: {
  issue: ListedIssue | null;
  workspaceSelector: string;
  stateOptions: Array<{ value: string; label: string }>;
  defaultStateId: string | undefined;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { t } = useTranslation(["issue", "project"]);
  const { pending, failed, submit } = useFormRequest();
  const ability = useAbility();
  const [uploading, setUploading] = useState(false);
  const request = workspaceRequest(workspaceSelector);
  const fields = useCustomFieldForm(workspaceSelector, "ISSUE", !!issue);
  const [create] = useMutation(createIssueMutation, { context: request });
  const [update] = useMutation(updateIssueMutation, { context: request });
  const [projectId, setProjectId] = useState(issue?.project?.id ?? "");
  const [parentId, setParentId] = useState<string | null>();
  const selectedParentId =
    parentId === undefined ? (issue?.parent?.id ?? "") : (parentId ?? "");
  const [assigneeId, setAssigneeId] = useState<string | null>();
  const [projectLoadFailed, setProjectLoadFailed] = useState(false);
  const [parentLoadFailed, setParentLoadFailed] = useState(false);
  const projects = useQuery(projectChoicesQuery, {
    context: request,
    fetchPolicy: "no-cache",
  });
  const parents = useQuery(parentChoicesQuery, {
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
  const parentPage = parents.data?.issues;
  const parentOptions = [
    { value: "none", label: t("no_parent") },
    ...(parentPage?.edges
      .filter(({ node }) => node.id !== issue?.id)
      .map(({ node }) => ({
        value: node.id,
        label: `#${node.number} · ${node.title}`,
      })) ?? []),
  ];
  if (
    issue?.parent &&
    !parentOptions.some(({ value }) => value === issue.parent?.id)
  ) {
    parentOptions.push({
      value: issue.parent.id,
      label: `#${issue.parent.number} · ${issue.parent.title}`,
    });
  }

  async function loadMoreParents(after: string) {
    setParentLoadFailed(false);
    try {
      await parents.fetchMore({
        variables: { after },
        updateQuery: (previous, { fetchMoreResult }) => ({
          issues: {
            ...fetchMoreResult.issues,
            edges: [...previous.issues.edges, ...fetchMoreResult.issues.edges],
          },
        }),
      });
    } catch {
      setParentLoadFailed(true);
    }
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
  const originalDueAt: string | null = issue?.dueAt ?? null;
  const localDueAt = originalDueAt
    ? formatLocalDateTime(new Date(originalDueAt))
    : "";
  const priorities = [
    t("priority_none"),
    t("priority_urgent"),
    t("priority_high"),
    t("priority_medium"),
    t("priority_low"),
  ];

  return (
    <form
      className="rounded-md border p-4"
      onSubmit={(event) => {
        if (uploading || !fields.ready) {
          event.preventDefault();
          return;
        }
        void submit(event, async (values) => {
          const deadline = formValue(values, "dueAt");
          const rawEstimate = formValue(values, "estimate").trim();
          const estimate = rawEstimate === "" ? null : Number(rawEstimate);
          const input = {
            title: formValue(values, "title"),
            description: formValue(values, "description") || null,
            stateId: formValue(values, "stateId"),
            projectId: projectId || null,
            parentId: issue ? parentId : (parentId ?? null),
            assigneeId,
            estimate,
            dueAt:
              deadline === localDueAt
                ? originalDueAt
                : deadline
                  ? new Date(deadline).toISOString()
                  : null,
            priority: Number(formValue(values, "priority")),
          };
          if (issue) await update({ variables: { id: issue.id, input } });
          else {
            const customFields = fields.validateAndCollectValues(values);
            if (!customFields) return;
            await create({ variables: { input: { ...input, customFields } } });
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
              name="stateId"
              disabled={pending}
              defaultValue={
                issue?.state.id ?? defaultStateId ?? stateOptions[0]?.value
              }
              items={stateOptions}
            />
          </FormLayoutItem>
          <FormLayoutItem span="1/2">
            <Select<string>
              label={t("priority")}
              name="priority"
              disabled={pending}
              defaultValue={String(issue?.priority ?? 0)}
              items={priorities.map((label, priority) => ({
                value: String(priority),
                label,
              }))}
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
            <Input
              label={t("due_at_local", {
                timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
              })}
              name="dueAt"
              type="datetime-local"
              step="0.001"
              defaultValue={localDueAt}
              onChange={(event) => {
                const field = event.currentTarget;
                const value = field.value;
                const invalid =
                  value && formatLocalDateTime(new Date(value)) !== value;
                field.setCustomValidity(invalid ? t("invalid_local_time") : "");
              }}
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
          <FormLayoutItem>
            <Select<string>
              label={t("parent_issue")}
              value={selectedParentId || "none"}
              onValueChange={(value) =>
                setParentId(value === "none" ? null : value || null)
              }
              disabled={pending || parents.loading}
              items={parentOptions}
            />
            {(parents.error || parentLoadFailed) && (
              <p role="alert">{t("load_failed")}</p>
            )}
            {parentPage?.pageInfo.hasNextPage &&
              parentPage.pageInfo.endCursor && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={pending || parents.loading}
                  onClick={() => {
                    const after = parentPage.pageInfo.endCursor;
                    if (after) void loadMoreParents(after);
                  }}
                >
                  {t("load_more_issues")}
                </Button>
              )}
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

// Match the HTML datetime-local serialization, including fractional seconds when present.
function formatLocalDateTime(date: Date) {
  return format(date, "yyyy-MM-dd'T'HH:mm:ss.SSS")
    .replace(/0+$/, "")
    .replace(/\.$/, "")
    .replace(/:00$/, "");
}
