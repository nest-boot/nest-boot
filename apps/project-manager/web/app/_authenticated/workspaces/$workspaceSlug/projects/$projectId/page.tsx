import { useQuery } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/thread-ui/card/index.js";
import {
  DataTable,
  createDataTableColumnHelper,
} from "@/components/thread-ui/data-table/index.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";
import { projectSearchSchema } from "@/schemas/project-search-schema.js";
import { useAuthUserContext } from "@/app/_authenticated/contexts/auth-user-context.js";
import { useStoredResourceSearch } from "@/hooks/use-resource-navigation.js";

import { Button } from "@/components/thread-ui/button";
import { Link } from "@/components/link";
import { Page } from "@/components/thread-ui/page";
import { useAbility } from "@/contexts/ability-context";
import { graphql } from "@/gql";
import { DetailLayout } from "../../components/detail-layout.js";
import {
  DetailProperties,
  PriorityProperty,
} from "../../components/detail-properties.js";
import { IssueTitle } from "../../issues/components/issue-title.js";
import { Comments } from "../../components/comments";
import { ProjectForm } from "../components/project-form";
import { ProjectLabels } from "../components/project-labels";
import { ProjectStatusLabel } from "../components/project-status-label";
import { WorkspaceDate } from "../../components/workspace-date";
import { useWorkspaceToday } from "../../hooks/use-workspace-today";
import { connectionPagination } from "../../components/connection-navigation";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context";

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
  const { search: backSearch } = useStoredResourceSearch({
    key: [useAuthUserContext().id, workspace.id, "projects"],
    searchSchema: projectSearchSchema,
  });
  const ability = useAbility();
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
  const issues = project?.issues.edges.map(({ node }) => node) ?? [];
  const issueColumns = createDataTableColumnHelper<(typeof issues)[number]>();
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
      <DetailLayout
        editor={
          project &&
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
          )
        }
        properties={
          project && (
            <DetailProperties>
              <div>
                <dt>{t("common:field.status")}</dt>
                <dd>
                  <ProjectStatusLabel status={project.status} />
                </dd>
              </div>
              <PriorityProperty value={project.priority} />
              {project.startDate && (
                <div>
                  <dt>{t("common:field.start_date")}</dt>
                  <dd>
                    <WorkspaceDate value={project.startDate} />
                  </dd>
                </div>
              )}
              {project.targetDate && (
                <div>
                  <dt>{t("target_date")}</dt>
                  <dd>
                    <WorkspaceDate
                      value={project.targetDate}
                      overdue={
                        project.targetDate < today &&
                        !project.archivedAt &&
                        !project.trashedAt &&
                        !["COMPLETED", "CANCELED"].includes(project.status.type)
                      }
                    />
                  </dd>
                </div>
              )}
              {members && (
                <>
                  <div>
                    <dt>{t("leader")}</dt>
                    <dd>{project.leader?.name ?? t("no_leader")}</dd>
                  </div>
                  <div>
                    <dt>{t("members")}</dt>
                    <dd>
                      {members.edges.map(({ node }) => node.name).join(", ") ||
                        t("no_members")}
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
            </DetailProperties>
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
                  <p className="wrap-anywhere whitespace-pre-wrap">
                    {project.description}
                  </p>
                </CardContent>
              </Card>
            )}
            <Card>
              <CardHeader>
                <CardTitle>
                  <h2>{t("issue:title")}</h2>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <DataTable
                  data={issues}
                  columns={issueColumns.columns([
                    issueColumns.column("title", {
                      listSlot: "primary",
                      header: t("issue:field.title"),
                      render: (props, { row }) => (
                        <div {...props}>
                          <IssueTitle issue={row.original} />
                        </div>
                      ),
                    }),
                  ])}
                  empty={<p>{t("no_issues")}</p>}
                  pagination={connectionPagination({
                    cursors,
                    setCursors,
                    pageInfo: project.issues.pageInfo,
                  })}
                />
              </CardContent>
            </Card>{" "}
          </>
        )}
      </DetailLayout>
    </Page>
  );
}
