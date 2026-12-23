import { useQuery } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/thread-ui/button";
import { Link } from "@/components/link";
import { Page } from "@/components/thread-ui/page";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout";
import { useAbility } from "@/contexts/ability-context";
import { graphql } from "@/gql";
import { Comments } from "../../components/comments";
import { ProjectForm } from "../components/project-form";
import { ProjectLabels } from "../components/project-labels";
import { ProjectStatusLabel } from "../components/project-status-label";
import { WorkspaceDate } from "../../components/workspace-date";
import { useWorkspaceToday } from "../../hooks/use-workspace-today";
import { ConnectionNavigation } from "../../components/connection-navigation";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context";
import {
  unsetPriority,
  usePriorityOptions,
} from "../../hooks/use-priority-options";

const projectQuery = graphql(`
  query WorkspaceProject(
    $projectId: ID!
    $after: String
    $withMembers: Boolean!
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
      }
      members(first: 30, after: $memberAfter) @include(if: $withMembers) {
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
      status {
        id
        name
        color
        type
      }
      archivedAt
      trashedAt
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
  const ability = useAbility();
  const priority = usePriorityOptions();
  const [editing, setEditing] = useState(false);
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [membersFailed, setMembersFailed] = useState(false);
  const { data, loading, error, refetch, fetchMore } = useQuery(projectQuery, {
    variables: {
      projectId,
      withMembers: ability.can("read", "WorkspaceMember"),
      after: cursors.at(-1),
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
  const selectedPriority = priority.options.find(
    ({ value }) => value === String(project?.priority ?? unsetPriority),
  );

  return (
    <Page
      title={project?.name ?? t("title")}
      description={project?.description ?? undefined}
    >
      <PageLayout>
        <PageLayoutSection>
          <Link
            className="text-sm underline"
            to="/workspaces/$workspaceSlug/projects"
            params={{ workspaceSlug: workspace.slug }}
          >
            {t("title")}
          </Link>
          {loading && <p role="status">{t("loading")}</p>}
          {error && <p role="alert">{t("load_failed")}</p>}
          {!loading && !error && !project && <p>{t("not_found")}</p>}
          {project && (
            <>
              <dl className="flex flex-wrap gap-4 text-sm">
                <div className="flex gap-2">
                  <dt className="font-medium">{t("status")}</dt>
                  <dd>
                    <ProjectStatusLabel status={project.status} />
                  </dd>
                </div>
                <div className="flex gap-2">
                  <dt className="font-medium">{priority.label}</dt>
                  <dd>{selectedPriority?.label}</dd>
                </div>
                {project.startDate && (
                  <div className="flex gap-2">
                    <dt className="font-medium">{t("start_date")}</dt>
                    <dd>
                      <WorkspaceDate value={project.startDate} />
                    </dd>
                  </div>
                )}
                {project.targetDate && (
                  <div className="flex gap-2">
                    <dt className="font-medium">{t("target_date")}</dt>
                    <dd>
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
                    </dd>
                  </div>
                )}
                {members && (
                  <>
                    <div className="flex gap-2">
                      <dt className="font-medium">{t("leader")}</dt>
                      <dd>{project.leader?.name ?? t("no_leader")}</dd>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <dt className="font-medium">{t("members")}</dt>
                      <dd>
                        {members.edges
                          .map(({ node }) => node.name)
                          .join(", ") || t("no_members")}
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
                      </dd>
                    </div>
                  </>
                )}
              </dl>
              {project.trashedAt && (
                <p role="status">{t("project_in_trash")}</p>
              )}
              {!project.trashedAt && project.archivedAt && (
                <p role="status">{t("project_archived")}</p>
              )}
              {!project.archivedAt &&
                !project.trashedAt &&
                ability.can("update", "Project") &&
                (editing ? (
                  <ProjectForm
                    project={project}
                    onCancel={() => setEditing(false)}
                    onSaved={async () => {
                      setEditing(false);
                      await refetch();
                    }}
                  />
                ) : (
                  <div>
                    <Button variant="outline" onClick={() => setEditing(true)}>
                      {t("edit_project")}
                    </Button>
                  </div>
                ))}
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
              <h2 className="font-medium">{t("issues")}</h2>
              {project.issues.edges.length === 0 ? (
                <p>{t("no_issues")}</p>
              ) : (
                <ul
                  aria-label={t("issues")}
                  className="divide-y rounded-md border"
                >
                  {project.issues.edges.map(({ node }) => (
                    <li
                      className="flex flex-wrap gap-3 px-4 py-2 text-sm"
                      key={node.id}
                    >
                      <span className="text-muted-foreground">
                        #{node.number}
                      </span>
                      <Link
                        className="flex-1 hover:underline"
                        to="/workspaces/$workspaceSlug/issues/$issueId"
                        params={{
                          workspaceSlug: workspace.slug,
                          issueId: node.id,
                        }}
                      >
                        {node.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <ConnectionNavigation
                cursors={cursors}
                setCursors={setCursors}
                pageInfo={project.issues.pageInfo}
              />
              {ability.can("read", "ProjectComment") && (
                <Comments
                  subject="ProjectComment"
                  ownerId={project.id}
                  key={project.id}
                  writable={!project.archivedAt && !project.trashedAt}
                />
              )}
            </>
          )}
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}
