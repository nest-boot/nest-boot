import { CombinedGraphQLErrors } from "@apollo/client";
import { useMutation } from "@apollo/client/react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Archive, ArchiveRestore, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { viewScope } from "@/schemas/list-view-search.js";
import { ResourceCard } from "@/components/resource-card.js";
import { ResourceTable } from "@/components/resource-table.js";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout/index.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";
import { projectSearchSchema } from "@/schemas/project-search-schema.js";

import { alertDialog } from "@/components/thread-ui/alert-dialog/index.js";
import { Page } from "@/components/thread-ui/page/index.js";
import { useAbility } from "@/contexts/ability-context.js";
import { graphql } from "@/gql/index.js";
import { useWorkspaceBulkActions } from "../hooks/use-workspace-bulk-actions.js";
import { useWorkspaceDataView } from "../hooks/use-workspace-data-view.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context.js";
import { useProjectListFilters } from "./components/use-project-list-filters.js";
import { ProjectForm } from "./components/project-form.js";
import { useProjectColumns } from "./components/use-project-columns.js";
import type { ResourceAction } from "@/components/resource-table.js";
import type { ListedProject } from "./components/use-project-columns.js";

const projectPageQuery = graphql(`
  query WorkspaceProjects(
    $first: Int!
    $after: String
    $withLabels: Boolean!
    $orderBy: ProjectOrder!
    $includeTrashed: Boolean!
    $includeArchived: Boolean!
    $filter: ProjectFilter
    $query: String
  ) {
    projects(
      first: $first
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
  const { t } = useTranslation("project");
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const includeArchived = Route.useSearch({
    select: ({ filter }) => viewScope(filter) !== "active",
  });
  const [actionPending, setActionPending] = useState(false);
  const [actionFailed, setActionFailed] = useState<string>();
  const context = { headers: { "x-workspace": workspace.slug } };
  const fields = useProjectListFilters(includeArchived);
  const busy = actionPending || creating;
  const bulk = useWorkspaceBulkActions();
  const [bulkPending, setBulkPending] = useState(false);
  const list = useWorkspaceDataView({
    resource: "PROJECT",
    route: Route,
    onSearchChange: () => setActionFailed(undefined),
    viewsDisabled: busy,
    filters: fields.filters,
    search: fields.search,
    sort: fields.sort,
    getColumns: useProjectColumns(),
    async request(client, params) {
      const { data, error } = await client.query({
        query: projectPageQuery,
        ...params,
      });
      if (!data) throw error ?? new Error("Missing projects response");
      return data.projects;
    },
    async requestCount(client, params) {
      const { data, error } = await client.query({
        query: projectsCountQuery,
        ...params,
      });
      if (!data) throw error ?? new Error("Missing projectsCount response");
      return data.projectsCount;
    },
  });
  const { scope } = list;
  const trashOpen = scope === "trash";
  const archiveOpen = scope === "archive";

  const [projectArchive] = useMutation(projectArchiveMutation, { context });
  const canUpdate = ability.can("update", "Project");
  const canDelete = ability.can("delete", "Project");
  const canChangeArchive = trashOpen ? canDelete : canUpdate;
  const canMoveToTrash = !trashOpen && canDelete;
  const [projectDelete] = useMutation(projectDeleteMutation, { context });
  const [projectUnarchive] = useMutation(projectUnarchiveMutation, { context });

  async function runAction(action: () => Promise<unknown>) {
    setActionPending(true);
    setActionFailed(undefined);
    try {
      await action();
      await refreshAfterMutation(() => list.refresh({ firstPage: true }));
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

  async function confirmDelete(project: ListedProject) {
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

  function actions(project: ListedProject) {
    const items: Array<ResourceAction> = [];
    const variables = { id: project.id };
    if (canChangeArchive) {
      const active = scope === "active";
      items.push({
        label: active ? t("common:action.archive") : t("common:action.restore"),
        icon: active ? <Archive /> : <ArchiveRestore />,
        disabled: busy,
        onClick: () =>
          runAction(() =>
            active
              ? projectArchive({ variables })
              : projectUnarchive({ variables }),
          ),
      });
    }
    if (canMoveToTrash) {
      items.push({
        label: t("common:trash.move"),
        icon: <Trash2 />,
        disabled: busy,
        onClick: () => confirmDelete(project),
      });
    }
    return items;
  }

  return (
    <Page
      variant="full"
      inert={bulkPending}
      aria-busy={bulkPending}
      title={t("title")}
      primaryAction={
        scope === "active" && ability.can("create", "Project") && !creating
          ? {
              label: t("common:action.create"),
              disabled: actionPending,
              onAction: () => setCreating(true),
            }
          : undefined
      }
    >
      <PageLayout>
        <PageLayoutSection>
          <ResourceCard>
            <ResourceTable
              label={t("title")}
              view={list}
              bulkActions={{
                getJob: bulk.getJob,
                onPendingChange: setBulkPending,
                disabled: busy,
                actions: {
                  update:
                    canUpdate && scope === "active"
                      ? bulk.action("projectBulkUpdate")
                      : undefined,
                  archive:
                    canChangeArchive && scope === "active"
                      ? bulk.action("projectBulkArchive")
                      : undefined,
                  restore:
                    canChangeArchive && scope !== "active"
                      ? bulk.action("projectBulkUnarchive")
                      : undefined,
                  trash: canMoveToTrash
                    ? bulk.action("projectBulkDelete")
                    : undefined,
                },
                description: (action) =>
                  action === "trash"
                    ? t("bulk.trash")
                    : action === "archive"
                      ? t("bulk.archive")
                      : t("bulk.restore"),
              }}
              empty={
                trashOpen
                  ? t("trash.empty")
                  : archiveOpen
                    ? t("list.empty_archived")
                    : t("empty")
              }
              resourceActions={
                canChangeArchive || canMoveToTrash ? actions : undefined
              }
              feedback={
                <>
                  {fields.feedback}
                  {list.labelError && <p role="alert">{list.labelError}</p>}
                  {actionFailed && <p role="alert">{actionFailed}</p>}
                </>
              }
            />
          </ResourceCard>
        </PageLayoutSection>
      </PageLayout>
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
    </Page>
  );
}
