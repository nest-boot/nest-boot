import { useQuery } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent } from "@/components/thread-ui/card/index.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";
import { projectSearchSchema } from "@/schemas/project-search-schema.js";
import { useAuthUserContext } from "@/app/_authenticated/contexts/auth-user-context.js";
import { useStoredResourceSearch } from "@/hooks/use-resource-navigation.js";

import { Button } from "@/components/thread-ui/button";
import { Link } from "@/components/link";
import { Page } from "@/components/thread-ui/page";
import { useAbility } from "@/contexts/ability-context";
import { graphql } from "@/gql";
import {
  PropertyList,
  PropertyRow,
} from "@/components/thread-ui/property-list/index.js";
import { WorkspaceMemberName } from "../../components/workspace-member-select.js";
import { Markdown } from "../../components/markdown.js";
import { DetailLayout } from "../../components/detail-layout.js";
import { PriorityRow } from "../../components/priority-property.js";
import { EmbeddedIssueList } from "../../issues/components/embedded-issue-list.js";
import { Comments } from "../../components/comments";
import { ProjectForm } from "../components/project-form";
import { ProjectLabels } from "../components/project-labels";
import { ProjectStatusLabel } from "../components/project-status-label";
import { WorkspaceDate } from "../../components/workspace-date";
import { useWorkspaceToday } from "../../hooks/use-workspace-today";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context";

const projectQuery = graphql(`
  query WorkspaceProject(
    $projectId: ID!
    $withMembers: Boolean!
    $withImages: Boolean!
    $memberAfter: String
  ) {
    project(id: $projectId) {
      id
      name
      description
      startDate
      targetDate
      priority
      leader @include(if: $withMembers) {
        id
        name
        user @include(if: $withImages) {
          id
          image
        }
      }
      members(first: 30, after: $memberAfter) @include(if: $withMembers) {
        edges {
          node {
            id
            name
            user @include(if: $withImages) {
              id
              image
            }
          }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
      status {
        id
        name
        color
        type
      }
      archivedAt
      trashedAt
    }
  }
`);

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/projects/$projectId/",
)({
  component: ProjectPage,
});

function ProjectPage() {
  const { t } = useTranslation("project");
  const { projectId } = Route.useParams();
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
  if (!ability.can("read", "Project")) {
    return (
      <Page title={t("title")}>
        <p>{t("read_denied")}</p>
      </Page>
    );
  }
  return (
    <ProjectDetails
      key={projectId}
      projectId={projectId}
      workspaceSelector={workspace.slug}
    />
  );
}

function ProjectDetails({
  projectId,
  workspaceSelector,
}: {
  projectId: string;
  workspaceSelector: string;
}) {
  const { t } = useTranslation("project");
  const today = useWorkspaceToday();
  const workspace = useSelectedWorkspaceContext();
  const { search: backSearch } = useStoredResourceSearch({
    key: [useAuthUserContext().id, workspace.id, "projects"],
    searchSchema: projectSearchSchema,
  });
  const ability = useAbility();
  const [editing, setEditing] = useState(false);
  const [membersFailed, setMembersFailed] = useState(false);
  const { data, loading, error, refetch, fetchMore } = useQuery(projectQuery, {
    variables: {
      projectId,
      withMembers: ability.can("read", "WorkspaceMember"),
      withImages: ability.can("read", "User"),
    },
    context: { headers: { "x-workspace": workspaceSelector } },
    fetchPolicy: "no-cache",
  });
  const project = data?.project;
  const members = project?.members;
  async function loadMembers() {
    setMembersFailed(false);
    try {
      await fetchMore({
        variables: { memberAfter: members?.pageInfo.endCursor },
        updateQuery(previous, { fetchMoreResult }) {
          const next = fetchMoreResult.project?.members;
          if (!previous.project?.members || !next) return previous;
          return {
            project: {
              ...previous.project,
              members: {
                ...next,
                edges: [...previous.project.members.edges, ...next.edges],
              },
            },
          };
        },
      });
    } catch {
      setMembersFailed(true);
    }
  }
  return (
    <Page
      breadcrumbActions={[
        {
          label: t("title"),
          render: (
            <Link
              to="/workspaces/$workspaceSlug/projects"
              params={{ workspaceSlug: workspace.slug }}
              search={backSearch}
            />
          ),
        },
      ]}
      title={project?.name ?? t("title")}
      primaryAction={
        project &&
        !project.archivedAt &&
        !project.trashedAt &&
        !editing &&
        ability.can("update", "Project")
          ? {
              label: t("common:action.edit"),
              "aria-label": t("edit"),
              onAction: () => setEditing(true),
            }
          : undefined
      }
    >
      {project &&
        !project.archivedAt &&
        !project.trashedAt &&
        ability.can("update", "Project") &&
        editing && (
          <ProjectForm
            project={project}
            onCancel={() => setEditing(false)}
            onSaved={async () => {
              setEditing(false);
              await refreshAfterMutation(refetch);
            }}
          />
        )}
      <DetailLayout
        properties={
          project && (
            <Card>
              <CardContent>
                <PropertyList aria-label={t("common:detail.properties")}>
                  <PropertyRow label={t("common:field.status")}>
                    <ProjectStatusLabel status={project.status} />
                  </PropertyRow>
                  <PriorityRow value={project.priority} />
                  {project.startDate && (
                    <PropertyRow label={t("common:field.start_date")}>
                      <WorkspaceDate value={project.startDate} />
                    </PropertyRow>
                  )}
                  {project.targetDate && (
                    <PropertyRow label={t("target_date")}>
                      <WorkspaceDate
                        value={project.targetDate}
                        overdue={
                          project.targetDate < today &&
                          !project.archivedAt &&
                          !project.trashedAt &&
                          !["COMPLETED", "CANCELED"].includes(
                            project.status.type,
                          )
                        }
                      />
                    </PropertyRow>
                  )}
                  {members && (
                    <>
                      <PropertyRow label={t("leader.label")}>
                        {project.leader ? (
                          <WorkspaceMemberName member={project.leader} />
                        ) : (
                          t("leader.empty")
                        )}
                      </PropertyRow>
                      <PropertyRow label={t("common:field.members")}>
                        <span>
                          {members.edges
                            .map(({ node }) => node.name)
                            .join(", ") || t("no_members")}
                        </span>
                        {members.pageInfo.hasNextPage && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={loading}
                            onClick={() => void loadMembers()}
                          >
                            {t("more_project_members")}
                          </Button>
                        )}
                        {membersFailed && (
                          <span role="alert">{t("members_failed")}</span>
                        )}
                      </PropertyRow>
                    </>
                  )}
                </PropertyList>
              </CardContent>
            </Card>
          )
        }
        related={
          project && (
            <>
              {ability.can("read", "ProjectLabel") && (
                <ProjectLabels
                  projectId={project.id}
                  editable={
                    !project.archivedAt &&
                    !project.trashedAt &&
                    ability.can("update", "Project")
                  }
                />
              )}
            </>
          )
        }
        discussion={
          project &&
          ability.can("read", "ProjectComment") && (
            <Comments
              subject="ProjectComment"
              ownerId={project.id}
              key={project.id}
              writable={!project.archivedAt && !project.trashedAt}
            />
          )
        }
      >
        {loading && <p role="status">{t("common:query.loading")}</p>}
        {error && <p role="alert">{t("load_failed")}</p>}
        {!loading && !error && !project && <p>{t("not_found")}</p>}
        {project && (
          <>
            {project.trashedAt && <p role="status">{t("trash.notice")}</p>}
            {!project.trashedAt && project.archivedAt && (
              <p role="status">{t("archived")}</p>
            )}
            {project.description && (
              <Card>
                <CardContent>
                  <Markdown>{project.description}</Markdown>
                </CardContent>
              </Card>
            )}
            {ability.can("read", "Issue") && (
              <EmbeddedIssueList projectId={project.id} />
            )}
          </>
        )}
      </DetailLayout>
    </Page>
  );
}
