import { useMutation, useQuery } from "@apollo/client/react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Link } from "@/components/link";
import { alertDialog } from "@/components/thread-ui/alert-dialog";
import { Button } from "@/components/thread-ui/button";
import { Input } from "@/components/thread-ui/input";
import { Page } from "@/components/thread-ui/page";
import { Select } from "@/components/thread-ui/select";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout";
import { useAbility } from "@/contexts/ability-context";
import { graphql } from "@/gql";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import { ConnectionNavigation } from "../components/connection-navigation";
import { formValue } from "../components/workspace-form";
import { ProjectForm } from "./components/project-form";
import { ProjectLabelFilter } from "./components/project-label-filter";
import { ProjectStatusLabel } from "./components/project-status-label";
import { useProjectStatusOptions } from "./components/use-project-status-options";

const projectPageQuery = graphql(`
  query WorkspaceProjects(
    $after: String
    $includeTrashed: Boolean!
    $includeArchived: Boolean!
    $filter: ProjectFilter
    $query: String
  ) {
    projects(
      first: 30
      after: $after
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

const archiveProjectMutation = graphql(`
  mutation ArchiveProject($id: ID!) {
    archiveProject(id: $id) {
      id
    }
  }
`);
const deleteProjectMutation = graphql(`
  mutation DeleteProject($id: ID!) {
    deleteProject(id: $id)
  }
`);
const unarchiveProjectMutation = graphql(`
  mutation UnarchiveProject($id: ID!) {
    unarchiveProject(id: $id) {
      id
    }
  }
`);

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/projects/",
)({
  component: ProjectsPage,
});

function ProjectsPage() {
  const { t } = useTranslation("project");
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
  return (
    <Page title={t("title")}>
      <PageLayout>
        <PageLayoutSection>
          {ability.can("read", "Project") ? (
            <WorkspaceProjects key={workspace.id} />
          ) : (
            <p>{t("read_denied")}</p>
          )}
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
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
  const [search, setSearch] = useState("");
  const [statusId, setStatusId] = useState("all");
  const [labelId, setLabelId] = useState<string | null>(null);
  const statuses = useProjectStatusOptions(view !== "active");
  const [actionPending, setActionPending] = useState(false);
  const [actionFailed, setActionFailed] = useState(false);
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const context = { headers: { "x-workspace": workspace.slug } };
  const filters = {
    includeTrashed: trashOpen,
    includeArchived: archiveOpen,
    query: search || null,
    filter:
      trashOpen || archiveOpen || statusId !== "all" || labelId !== null
        ? {
            ...(trashOpen && { trashed_at: { $ne: null } }),
            ...(archiveOpen && { archived_at: { $ne: null } }),
            ...(statusId !== "all" && { status_id: { $eq: statusId } }),
            ...(labelId !== null && {
              label_id: { $eq: labelId === "none" ? null : labelId },
            }),
          }
        : null,
  };
  const { data, loading, error, refetch } = useQuery(projectPageQuery, {
    variables: { ...filters, after: cursors.at(-1) },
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
  const [archiveProject] = useMutation(archiveProjectMutation, { context });
  const canUpdate = ability.can("update", "Project");
  const canDelete = ability.can("delete", "Project");
  const [deleteProject] = useMutation(deleteProjectMutation, { context });
  const [unarchiveProject] = useMutation(unarchiveProjectMutation, { context });
  const projects = data?.projects;

  function toggleView(target: "archive" | "trash") {
    setView(view === target ? "active" : target);
    setCreating(false);
    setActionFailed(false);
    setStatusId("all");
    setCursors([null]);
  }

  async function runAction(action: () => Promise<unknown>) {
    setActionPending(true);
    setActionFailed(false);
    try {
      await action();
      setCursors([null]);
      await Promise.all([refetch({ after: null }), refetchCount()]);
    } catch {
      setActionFailed(true);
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
      await runAction(() => deleteProject({ variables: { id: project.id } }));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {view === "active" && ability.can("create", "Project") && !creating && (
          <Button onClick={() => setCreating(true)}>{t("new_project")}</Button>
        )}
        <Button
          variant="outline"
          aria-pressed={archiveOpen}
          disabled={actionPending}
          onClick={() => toggleView("archive")}
        >
          {t("archived_projects")}
        </Button>
        <Button
          variant="outline"
          aria-pressed={trashOpen}
          disabled={actionPending}
          onClick={() => toggleView("trash")}
        >
          {t("deleted_projects")}
        </Button>
      </div>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setSearch(
            formValue(new FormData(event.currentTarget), "search").trim(),
          );
          setCursors([null]);
        }}
      >
        <Input
          key={search}
          name="search"
          type="search"
          label={t("search_projects")}
          maxLength={240}
          defaultValue={search}
        />
        <Select<string>
          label={t("filter_by_status")}
          items={[
            { value: "all", label: t("all_statuses") },
            ...statuses.options,
          ]}
          value={statusId}
          disabled={statuses.loading || Boolean(statuses.error)}
          onValueChange={(value) => {
            setStatusId(value ?? "all");
            setCursors([null]);
          }}
        />
        <Button variant="outline" type="submit">
          {t("search_action")}
        </Button>
        {ability.can("read", "ProjectLabel") && (
          <ProjectLabelFilter
            value={labelId}
            onChange={(id) => {
              setLabelId(id);
              setCursors([null]);
            }}
          />
        )}
      </form>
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
      {actionFailed && <p role="alert">{t("project_action_failed")}</p>}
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
                              archiveProject({ variables: { id: node.id } }),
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
                              unarchiveProject({ variables: { id: node.id } }),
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
  );
}
