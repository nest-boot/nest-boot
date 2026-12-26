import { CombinedGraphQLErrors } from "@apollo/client";
import { useMutation, useQuery } from "@apollo/client/react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { getListSearch } from "@/lib/graphql-connection.js";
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
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import { ConnectionNavigation } from "../components/connection-navigation";
import { ProjectListFilters } from "./components/project-list-filters.js";
import { ProjectForm } from "./components/project-form";
import { ProjectStatusLabel } from "./components/project-status-label";

const projectPageQuery = graphql(`
  query WorkspaceProjects(
    $after: String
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
  const [view, setView] = useState<"active" | "archive" | "trash">("active");
  const trashOpen = view === "trash";
  const archiveOpen = view === "archive";
  const search = Route.useSearch();
  const updateSearch = Route.useNavigate();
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
  const { data, loading, error, refetch } = useQuery(projectPageQuery, {
    variables: { ...filters, orderBy: search.orderBy, after: cursors.at(-1) },
    context,
    fetchPolicy: "no-cache",
  });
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

  function toggleView(target: "archive" | "trash") {
    setView(view === target ? "active" : target);
    setCreating(false);
    setActionFailed(undefined);
    if (search.filter?.status_id) {
      const { status_id: _, ...rest } = search.filter;
      void updateSearch({
        replace: true,
        search: {
          ...search,
          filter: Object.keys(rest).length ? rest : undefined,
        },
      });
    }
    setCursors([null]);
  }

  async function runAction(action: () => Promise<unknown>) {
    setActionPending(true);
    setActionFailed(undefined);
    try {
      await action();
      setCursors([null]);
      await Promise.all([refetch({ after: null }), refetchCount()]);
    } catch (error) {
      setActionFailed(
        CombinedGraphQLErrors.is(error) &&
          error.errors[0]?.extensions?.code === "CONFLICT"
          ? error.errors[0].message
          : t("project_action_failed"),
      );
    } finally {
      setActionPending(false);
    }
  }

  async function confirmDelete(project: { id: string; name: string }) {
    const confirmed = await alertDialog({
      title: t("delete_project_title", { name: project.name }),
      description: t("delete_project_description"),
      variant: "destructive",
      confirmText: t("delete_project"),
      cancelText: t("cancel"),
    });
    if (confirmed) {
      await runAction(() => projectDelete({ variables: { id: project.id } }));
    }
  }

  return (
    <Page
      title={t("title")}
      secondaryActions={[
        {
          key: "archive",
          label: t("archived_projects"),
          "aria-pressed": archiveOpen,
          disabled: actionPending,
          onAction: () => toggleView("archive"),
        },
        {
          key: "trash",
          label: t("deleted_projects"),
          "aria-pressed": trashOpen,
          disabled: actionPending,
          onAction: () => toggleView("trash"),
        },
      ]}
      primaryAction={
        view === "active" && ability.can("create", "Project") && !creating
          ? { label: t("new_project"), onAction: () => setCreating(true) }
          : undefined
      }
    >
      <PageLayout>
        <PageLayoutSection>
          <div className="space-y-4">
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
                void updateSearch({
                  replace: true,
                  search: getListSearch(projectSearchSchema, value),
                });
              }}
            />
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
            {creating && (
              <ProjectForm
                onCancel={() => setCreating(false)}
                onSaved={(projectId) =>
                  navigate({
                    to: "/workspaces/$workspaceSlug/projects/$projectId",
                    params: { workspaceSlug: workspace.slug, projectId },
                  })
                }
              />
            )}
            {error && <p role="alert">{t("load_failed")}</p>}
            {actionFailed && <p role="alert">{actionFailed}</p>}
            {loading && <p role="status">{t("loading")}</p>}
            {!loading && projects && (
              <>
                {projects.edges.length === 0 ? (
                  <p>
                    {trashOpen
                      ? t("no_deleted_projects")
                      : archiveOpen
                        ? t("no_archived_projects")
                        : t("empty")}
                  </p>
                ) : (
                  <ul className="divide-y rounded-md border">
                    {projects.edges.map(({ node }) => (
                      <li className="space-y-1 p-4" key={node.id}>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-3">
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
                                {t("archive_project")}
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
                                {t("restore_project")}
                              </Button>
                            )}
                            {!trashOpen && canDelete && (
                              <Button
                                variant="ghost"
                                disabled={actionPending}
                                onClick={() => void confirmDelete(node)}
                              >
                                {t("delete_project")}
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
                <ConnectionNavigation
                  cursors={cursors}
                  setCursors={setCursors}
                  pageInfo={projects.pageInfo}
                />
              </>
            )}
          </div>
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}
