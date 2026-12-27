import { CombinedGraphQLErrors } from "@apollo/client";
import { useMutation, useQuery } from "@apollo/client/react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { getListSearch, hasListFilters } from "@/lib/graphql-connection.js";
import { Card, CardContent } from "@/components/thread-ui/card/index.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";
import {
  ListEmpty,
  ListReadError,
  QueryLoading,
} from "@/components/query-feedback.js";
import { Select } from "@/components/thread-ui/select/index.js";
import { useAuthUserContext } from "@/app/_authenticated/contexts/auth-user-context.js";
import { useStoredResourceSearch } from "@/hooks/use-resource-navigation.js";
import { projectSearchSchema } from "@/schemas/project-search-schema.js";

import { Link } from "@/components/link";
import { alertDialog } from "@/components/thread-ui/alert-dialog";
import { Button } from "@/components/thread-ui/button";
import { Page } from "@/components/thread-ui/page";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout";
import { useAbility } from "@/contexts/ability-context";
import { graphql } from "@/gql";
import {
  GroupContinuation,
  LabelCell,
  LabelSections,
  useLabelView,
} from "../components/label-view.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import { ConnectionNavigation } from "../components/connection-navigation";
import { ProjectListFilters } from "./components/project-list-filters.js";
import { ProjectForm } from "./components/project-form";
import { ProjectStatusLabel } from "./components/project-status-label";

const projectPageQuery = graphql(`
  query WorkspaceProjects(
    $after: String
    $withLabels: Boolean!
    $orderBy: ProjectOrder!
    $includeTrashed: Boolean!
    $includeArchived: Boolean!
    $filter: ProjectFilter
    $query: String
  ) {
    projects(
      first: 30
      after: $after
      orderBy: $orderBy
      includeTrashed: $includeTrashed
      includeArchived: $includeArchived
      filter: $filter
      query: $query
    ) {
      edges {
        node {
          id
          name
          description
          labelIds @include(if: $withLabels)
          status {
            id
            name
            color
            type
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

const projectsCountQuery = graphql(`
  query WorkspaceProjectCount(
    $includeTrashed: Boolean!
    $includeArchived: Boolean!
    $filter: ProjectFilter
    $query: String
  ) {
    projectsCount(
      includeTrashed: $includeTrashed
      includeArchived: $includeArchived
      filter: $filter
      query: $query
    ) {
      count
      precision
    }
  }
`);

const projectArchiveMutation = graphql(`
  mutation ProjectArchive($id: ID!) {
    projectArchive(id: $id) {
      id
    }
  }
`);
const projectDeleteMutation = graphql(`
  mutation ProjectDelete($id: ID!) {
    projectDelete(id: $id)
  }
`);
const projectUnarchiveMutation = graphql(`
  mutation ProjectUnarchive($id: ID!) {
    projectUnarchive(id: $id) {
      id
    }
  }
`);

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/projects/",
)({
  component: ProjectsPage,
  validateSearch: projectSearchSchema,
});

function ProjectsPage() {
  const { t } = useTranslation("project");
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
  if (!ability.can("read", "Project"))
    return (
      <Page title={t("title")}>
        <p>{t("read_denied")}</p>
      </Page>
    );
  return <WorkspaceProjects key={workspace.id} />;
}

function WorkspaceProjects() {
  const { t, i18n } = useTranslation("project");
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const search = Route.useSearch();
  const view = search.view ?? "active";
  const trashOpen = view === "trash";
  const archiveOpen = view === "archive";

  const updateSearch = Route.useNavigate();
  const { setSearch } = useStoredResourceSearch({
    key: [useAuthUserContext().id, workspace.id, "projects"],
    searchSchema: projectSearchSchema,
    search,
  });

  const labelView = useLabelView("ProjectLabel", search, (next) => {
    setCursors([null]);
    changeSearch({ ...search, ...next });
  });
  function changeSearch(next: typeof search) {
    // A detail link can be followed before the router commits the new list.
    setSearch(next);
    void updateSearch({ replace: true, search: next });
  }

  const [actionPending, setActionPending] = useState(false);
  const [actionFailed, setActionFailed] = useState<string>();
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const context = { headers: { "x-workspace": workspace.slug } };
  const filter = {
    ...search.filter,
    ...(trashOpen && { trashed_at: { $ne: null } }),
    ...(archiveOpen && { archived_at: { $ne: null } }),
  };
  const filters = {
    includeTrashed: trashOpen,
    includeArchived: archiveOpen,
    query: search.query || null,
    filter: Object.keys(filter).length ? filter : null,
  };
  const { data, loading, error, refetch, fetchMore } = useQuery(
    projectPageQuery,
    {
      variables: {
        withLabels:
          ability.can("read", "ProjectLabel") &&
          Boolean(search.groupByLabel || search.labelColumn),
        ...filters,
        orderBy: search.orderBy,
        after: cursors.at(-1),
      },
      context,
      fetchPolicy: "no-cache",
    },
  );
  async function appendGroupPage(after: string) {
    await fetchMore({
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
  }
  const { data: countData, refetch: refetchCount } = useQuery(
    projectsCountQuery,
    {
      variables: filters,
      context: { ...context, queryDeduplication: false },
      fetchPolicy: "no-cache",
    },
  );
  const count = countData?.projectsCount;
  const formattedCount =
    count && new Intl.NumberFormat(i18n.resolvedLanguage).format(count.count);
  const [projectArchive] = useMutation(projectArchiveMutation, { context });
  const canUpdate = ability.can("update", "Project");
  const canDelete = ability.can("delete", "Project");
  const [projectDelete] = useMutation(projectDeleteMutation, { context });
  const [projectUnarchive] = useMutation(projectUnarchiveMutation, { context });
  const projects = data?.projects;

  function selectView(target: typeof view) {
    setActionFailed(undefined);
    const { status_id: _, ...filter } = search.filter ?? {};
    changeSearch({
      ...search,
      view: target,
      filter: Object.keys(filter).length ? filter : undefined,
    });
    setCursors([null]);
  }

  async function runAction(action: () => Promise<unknown>) {
    setActionPending(true);
    setActionFailed(undefined);
    try {
      await action();
      setCursors([null]);
      await refreshAfterMutation(() =>
        Promise.all([refetch({ after: null }), refetchCount()]),
      );
    } catch (error) {
      setActionFailed(
        CombinedGraphQLErrors.is(error) &&
          error.errors[0]?.extensions?.code === "CONFLICT"
          ? error.errors[0].message
          : t("action_failed"),
      );
    } finally {
      setActionPending(false);
    }
  }

  async function confirmDelete(project: { id: string; name: string }) {
    const confirmed = await alertDialog({
      title: t("trash.confirm_title", { name: project.name }),
      description: t("trash.description"),
      variant: "destructive",
      confirmText: t("common:trash.move"),
      cancelText: t("common:action.cancel"),
    });
    if (confirmed) {
      await runAction(() => projectDelete({ variables: { id: project.id } }));
    }
  }

  return (
    <Page
      title={t("title")}
      primaryAction={
        view === "active" && ability.can("create", "Project") && !creating
          ? {
              label: t("common:action.create"),
              onAction: () => setCreating(true),
            }
          : undefined
      }
    >
      <PageLayout>
        <PageLayoutSection>
          {creating && (
            <ProjectForm
              onCancel={() => setCreating(false)}
              onSaved={(projectId) =>
                navigate({
                  ignoreBlocker: true,
                  to: "/workspaces/$workspaceSlug/projects/$projectId",
                  params: { workspaceSlug: workspace.slug, projectId },
                })
              }
            />
          )}
          <Card>
            <CardContent>
              <div className="space-y-4">
                <div className="flex flex-wrap items-end gap-3">
                  <Select<typeof view>
                    label={t("list.view")}
                    className="w-auto min-w-40"
                    items={[
                      { value: "active", label: t("list.active") },
                      { value: "archive", label: t("list.archived") },
                      { value: "trash", label: t("common:trash.title") },
                    ]}
                    value={view}
                    disabled={actionPending || creating}
                    onValueChange={(value) => {
                      if (value && value !== view) selectView(value);
                    }}
                  />
                  {labelView.controls}
                </div>
                <ProjectListFilters
                  includeArchived={view !== "active"}
                  loading={loading}
                  value={{
                    query: search.query ?? "",
                    filter: search.filter ?? {},
                    orderBy: search.orderBy,
                  }}
                  onChange={(value) => {
                    setCursors([null]);
                    changeSearch({
                      ...getListSearch(projectSearchSchema, value),
                      view: search.view,
                      labelColumn: search.labelColumn,
                      groupByLabel: search.groupByLabel,
                    });
                  }}
                />
                {count && (
                  <p
                    className="text-muted-foreground text-sm"
                    aria-live="polite"
                  >
                    {count.precision === "AT_LEAST"
                      ? t("list.result_count_at_least", {
                          formatted: formattedCount,
                        })
                      : t("list.result_count", {
                          count: count.count,
                          formatted: formattedCount,
                        })}
                  </p>
                )}
                {error && <ListReadError error={error} retry={refetch} />}
                {actionFailed && <p role="alert">{actionFailed}</p>}
                {loading && <QueryLoading />}
                {!loading && projects && (
                  <>
                    {projects.edges.length === 0 ? (
                      <ListEmpty
                        filtered={hasListFilters(search)}
                        title={
                          trashOpen
                            ? t("trash.empty")
                            : archiveOpen
                              ? t("list.empty_archived")
                              : t("empty")
                        }
                      />
                    ) : (
                      <LabelSections
                        group={labelView.group}
                        items={projects.edges.map(({ node }) => node)}
                      >
                        {(rows) => (
                          <ul className="divide-y">
                            {rows.map((node) => (
                              <li className="space-y-1 p-4" key={node.id}>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex min-w-40 flex-1 flex-wrap items-center gap-3">
                                    <Link
                                      className="font-medium hover:underline"
                                      to="/workspaces/$workspaceSlug/projects/$projectId"
                                      params={{
                                        workspaceSlug: workspace.slug,
                                        projectId: node.id,
                                      }}
                                    >
                                      {node.name}
                                    </Link>
                                    <ProjectStatusLabel status={node.status} />
                                  </div>
                                  {labelView.column && (
                                    <div className="min-w-32 flex-1 space-y-1">
                                      <span className="text-muted-foreground text-xs">
                                        {labelView.column.name}
                                      </span>
                                      <LabelCell
                                        row={node}
                                        column={labelView.column}
                                      />
                                    </div>
                                  )}
                                  <div className="flex flex-wrap gap-2">
                                    {view === "active" && canUpdate && (
                                      <Button
                                        variant="ghost"
                                        disabled={actionPending}
                                        onClick={() =>
                                          void runAction(() =>
                                            projectArchive({
                                              variables: { id: node.id },
                                            }),
                                          )
                                        }
                                      >
                                        {t("common:action.archive")}
                                      </Button>
                                    )}
                                    {((trashOpen && canDelete) ||
                                      (archiveOpen && canUpdate)) && (
                                      <Button
                                        variant="ghost"
                                        disabled={actionPending}
                                        onClick={() =>
                                          void runAction(() =>
                                            projectUnarchive({
                                              variables: { id: node.id },
                                            }),
                                          )
                                        }
                                      >
                                        {t("common:action.restore")}
                                      </Button>
                                    )}
                                    {!trashOpen && canDelete && (
                                      <Button
                                        variant="ghost"
                                        disabled={actionPending}
                                        onClick={() => void confirmDelete(node)}
                                      >
                                        {t("common:trash.move")}
                                      </Button>
                                    )}
                                  </div>
                                </div>
                                {node.description && (
                                  <p className="text-sm">{node.description}</p>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                      </LabelSections>
                    )}
                    {labelView.group ? (
                      <GroupContinuation
                        page={projects.pageInfo}
                        load={appendGroupPage}
                      />
                    ) : (
                      <ConnectionNavigation
                        cursors={cursors}
                        setCursors={setCursors}
                        pageInfo={projects.pageInfo}
                      />
                    )}
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}
