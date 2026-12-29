import { useMutation, useQuery } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { PageLayoutSection } from "@/components/thread-ui/page-layout/index.js";
import { QueryReadError } from "@/components/query-feedback.js";
import { useAbility } from "@/contexts/ability-context.js";
import { graphql } from "@/gql/index.js";
import { ProjectStatusType } from "@/gql/graphql.js";
import { SettingsPage } from "../settings-page.js";
import { StatusList } from "../status-list.js";
import { workspaceRequest } from "../../components/workspace-form.js";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context.js";
import { useProjectStatusNames } from "../../projects/components/project-status-label.js";

const statusesQuery = graphql(`
  query WorkspaceProjectStatusesForSettings($withCounts: Boolean!) {
    selectedWorkspace {
      id
      projectStatuses(first: 50, includeArchived: true) {
        edges {
          node {
            id
            name
            usage: projectsCount @include(if: $withCounts) {
              count
              precision
            }
            color
            description
            type
            indefinite
            archivedAt
          }
        }
      }
    }
  }
`);

const projectStatusCreateMutation = graphql(`
  mutation ProjectStatusCreate($input: ProjectStatusCreateInput!) {
    projectStatusCreate(input: $input) {
      id
    }
  }
`);

const projectStatusUpdateMutation = graphql(`
  mutation ProjectStatusUpdate($id: ID!, $input: ProjectStatusUpdateInput!) {
    projectStatusUpdate(id: $id, input: $input) {
      id
    }
  }
`);

const projectStatusMoveMutation = graphql(`
  mutation ProjectStatusMove($id: ID!, $input: ProjectStatusMoveInput!) {
    projectStatusMove(id: $id, input: $input) {
      id
    }
  }
`);

const projectStatusArchiveMutation = graphql(`
  mutation ProjectStatusArchive($id: ID!) {
    projectStatusArchive(id: $id) {
      id
    }
  }
`);

const projectStatusUnarchiveMutation = graphql(`
  mutation ProjectStatusUnarchive($id: ID!) {
    projectStatusUnarchive(id: $id) {
      id
    }
  }
`);

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/settings/project-statuses/",
)({ component: ProjectStatusesPage });

function ProjectStatusesPage() {
  const { t } = useTranslation("project");
  const ability = useAbility();
  const workspace = useSelectedWorkspaceContext();

  if (!ability.can("read", "ProjectStatus"))
    return (
      <SettingsPage title={t("status_settings.title")}>
        <PageLayoutSection>
          <p>{t("status_settings.read_denied")}</p>
        </PageLayoutSection>
      </SettingsPage>
    );
  return (
    <ProjectStatusSettings
      key={workspace.id}
      canEdit={ability.can("write", "ProjectStatus")}
    />
  );
}

function ProjectStatusSettings({ canEdit }: { canEdit: boolean }) {
  const { t } = useTranslation(["project", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const context = workspaceRequest(workspace.slug);
  const { categories, statusName } = useProjectStatusNames();
  const categoryOptions = [
    ProjectStatusType.BACKLOG,
    ProjectStatusType.PLANNED,
    ProjectStatusType.STARTED,
    ProjectStatusType.COMPLETED,
    ProjectStatusType.CANCELED,
  ].map((value) => ({ value, label: categories[value] }));
  const { data, error, loading, refetch } = useQuery(statusesQuery, {
    context,
    variables: { withCounts: useAbility().can("read", "Project") },
    fetchPolicy: "no-cache",
  });
  const [projectStatusCreate] = useMutation(projectStatusCreateMutation, {
    context,
  });
  const [projectStatusUpdate] = useMutation(projectStatusUpdateMutation, {
    context,
  });
  const [projectStatusMove] = useMutation(projectStatusMoveMutation, {
    context,
  });
  const [projectStatusArchive] = useMutation(projectStatusArchiveMutation, {
    context,
  });
  const [projectStatusUnarchive] = useMutation(projectStatusUnarchiveMutation, {
    context,
  });
  return (
    <SettingsPage
      title={t("status_settings.title")}
      description={t("status_settings.hint")}
    >
      <PageLayoutSection>
        {loading && !data && <p role="status">{t("common:query.loading")}</p>}
        {error && <QueryReadError retry={refetch} />}
        {data?.selectedWorkspace && (
          <StatusList<ProjectStatusType>
            kind="project"
            canEdit={canEdit}
            categories={categoryOptions}
            defaultType={ProjectStatusType.BACKLOG}
            statuses={data.selectedWorkspace.projectStatuses.edges.map(
              ({ node }) => ({ ...node, label: statusName(node) }),
            )}
            refetch={refetch}
            onSave={async (id, type, fields, indefinite) => {
              const input = { ...fields, indefinite };
              if (id) await projectStatusUpdate({ variables: { id, input } });
              else
                await projectStatusCreate({
                  variables: { input: { ...input, type } },
                });
            }}
            onMove={(id, input) =>
              projectStatusMove({ variables: { id, input } })
            }
            onArchive={(id, archived) =>
              archived
                ? projectStatusUnarchive({ variables: { id } })
                : projectStatusArchive({ variables: { id } })
            }
          />
        )}
      </PageLayoutSection>
    </SettingsPage>
  );
}
