import { useQuery } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
import { t } from "i18next";
import { useTranslation } from "react-i18next";
import { FolderKanban, ListTodo } from "lucide-react";
import { Card, CardContent } from "@/components/thread-ui/card/index.js";
import { Link } from "@/components/link.js";
import { OverviewCard, OverviewError } from "@/components/overview-card.js";
import { Button } from "@/components/thread-ui/button/index.js";
import { Page } from "@/components/thread-ui/page/index.js";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout/index.js";
import { useAbility } from "@/contexts/ability-context.js";
import { graphql } from "@/gql/index.js";
import { WorkspaceDate } from "./components/workspace-date.js";
import { ProgressBar } from "./cycles/progress-bar.js";
import { workspaceRequest } from "./components/workspace-form.js";
import { useSelectedWorkspaceContext } from "./contexts/selected-workspace-context.js";

const overviewCounts = graphql(`
  query WorkspaceOverviewCounts(
    $projects: Boolean!
    $issues: Boolean!
    $cycles: Boolean!
    $projectFilter: ProjectFilter!
    $issueFilter: IssueFilter!
  ) {
    currentWorkspace @include(if: $cycles) {
      id
      activeCycle {
        id
        number
        name
        startDate
        endDate
        progress
      }
    }
    projectsCount(filter: $projectFilter) @include(if: $projects) {
      count
      precision
    }
    issuesCount(filter: $issueFilter) @include(if: $issues) {
      count
      precision
    }
  }
`);

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/",
)({
  component: Overview,
  beforeLoad: () => ({ title: t("common:overview.title") }),
});

function Overview() {
  const workspace = useSelectedWorkspaceContext();
  return <WorkspaceOverview key={workspace.id} />;
}

function WorkspaceOverview() {
  const { t, i18n } = useTranslation();
  const ability = useAbility();
  const workspace = useSelectedWorkspaceContext();
  const projects = ability.can("read", "Project");
  const issues = ability.can("read", "Issue");
  const cycles = ability.can("read", "Cycle") && issues;
  const members = ability.can("read", "WorkspaceMember");
  const keys = ability.can("read", "WorkspaceApiKey");
  const { data, error, refetch } = useQuery(overviewCounts, {
    context: { ...workspaceRequest(workspace.slug), queryDeduplication: false },
    variables: {
      projects,
      issues,
      cycles,
      projectFilter: { status_type: { $eq: "STARTED" } },
      issueFilter: {
        status_type: { $nin: ["COMPLETED", "CANCELED", "DUPLICATE"] },
      },
    },
    skip: !projects && !issues,
    fetchPolicy: "no-cache",
  });
  const format = new Intl.NumberFormat(i18n.resolvedLanguage);
  const projectCount = data?.projectsCount;
  const issueCount = data?.issuesCount;
  const cycle = data?.currentWorkspace?.activeCycle;
  const cards = [
    projects && {
      title: t("project:title"),
      description: t("workspace:overview.projects"),
      icon: <FolderKanban />,
      to: "/workspaces/$workspaceSlug/projects",
      action: t("workspace:overview.view_projects"),
      count:
        projectCount &&
        (projectCount.precision === "AT_LEAST"
          ? t("project:list.result_count_at_least", {
              formatted: format.format(projectCount.count),
            })
          : t("project:list.result_count", {
              count: projectCount.count,
              formatted: format.format(projectCount.count),
            })),
    },
    issues && {
      title: t("issue:title"),
      description: t("workspace:overview.issues"),
      icon: <ListTodo />,
      to: "/workspaces/$workspaceSlug/issues",
      action: t("workspace:overview.view_issues"),
      count:
        issueCount &&
        (issueCount.precision === "AT_LEAST"
          ? t("issue:list.result_count_at_least", {
              formatted: format.format(issueCount.count),
            })
          : t("issue:list.result_count", {
              count: issueCount.count,
              formatted: format.format(issueCount.count),
            })),
    },
  ] as const;

  return (
    <Page
      title={t("common:overview.title")}
      description={t("workspace:overview.description", {
        name: workspace.name,
      })}
    >
      <PageLayout>
        {error && (
          <PageLayoutSection>
            <OverviewError onRetry={() => void refetch()} />
          </PageLayoutSection>
        )}
        {cycle && (
          <PageLayoutSection>
            <Card>
              <CardContent>
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-medium">
                      <Link
                        to="/workspaces/$workspaceSlug/cycles"
                        params={{ workspaceSlug: workspace.slug }}
                        className="hover:underline"
                      >
                        {t("cycle:active", { number: cycle.number })}
                        {cycle.name && " · " + cycle.name}
                      </Link>
                    </h2>
                    <span className="text-muted-foreground">
                      <WorkspaceDate value={cycle.startDate} /> –{" "}
                      <WorkspaceDate value={cycle.endDate} />
                    </span>
                  </div>
                  <ProgressBar
                    title={t("cycle:report.title")}
                    value={cycle.progress}
                  />
                </div>
              </CardContent>
            </Card>
          </PageLayoutSection>
        )}
        {cards.map(
          (card) =>
            card && (
              <PageLayoutSection
                key={card.to}
                span={projects && issues ? "1/2" : "full"}
              >
                <OverviewCard
                  title={card.title}
                  icon={card.icon}
                  description={card.description}
                  action={
                    <Button
                      variant="outline"
                      render={
                        <Link
                          to={card.to}
                          params={{ workspaceSlug: workspace.slug }}
                        />
                      }
                    >
                      {card.action}
                    </Button>
                  }
                >
                  {card.count && (
                    <p className="text-xl font-semibold tabular-nums">
                      {card.count}
                    </p>
                  )}
                </OverviewCard>
              </PageLayoutSection>
            ),
        )}
        {(members || keys) && (
          <PageLayoutSection>
            <div className="flex flex-wrap gap-2">
              {members && (
                <Button
                  variant="ghost"
                  render={
                    <Link
                      to="/workspaces/$workspaceSlug/members"
                      params={{ workspaceSlug: workspace.slug }}
                    />
                  }
                >
                  {t("workspace:overview.manage_members")}
                </Button>
              )}
              {keys && (
                <Button
                  variant="ghost"
                  render={
                    <Link
                      to="/workspaces/$workspaceSlug/api-keys"
                      params={{ workspaceSlug: workspace.slug }}
                    />
                  }
                >
                  {t("common:overview.view_api_keys")}
                </Button>
              )}
            </div>
          </PageLayoutSection>
        )}
      </PageLayout>
    </Page>
  );
}
