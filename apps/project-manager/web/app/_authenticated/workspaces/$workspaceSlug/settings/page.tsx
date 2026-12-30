import { useQuery } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
import { t } from "i18next";
import {
  BookOpen,
  CircleDashed,
  CircleGauge,
  History,
  Inbox,
  KeyRound,
  Settings,
  Tags,
  Users,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card } from "@/components/thread-ui/card/index.js";
import { Link } from "@/components/link.js";
import {
  List,
  ListItem,
  ListItemValue,
} from "@/components/thread-ui/list/index.js";
import { Page } from "@/components/thread-ui/page/index.js";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout/index.js";
import { useAbility } from "@/contexts/ability-context.js";
import { graphql } from "@/gql/index.js";
import { workspaceRequest } from "../components/workspace-form.js";
import { StatusSettingsIcon } from "../components/workspace-icons.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context.js";
import { useEstimateScales } from "./estimate-scales.js";

const overview = graphql(`
  query WorkspaceSettingsOverview(
    $issueLabels: Boolean!
    $projectLabels: Boolean!
    $issueStatuses: Boolean!
    $projectStatuses: Boolean!
    $planning: Boolean!
  ) {
    currentWorkspace {
      id
      issueStatuses(first: 50) @include(if: $issueStatuses) {
        edges {
          node {
            id
          }
        }
      }
      projectStatuses(first: 50) @include(if: $projectStatuses) {
        edges {
          node {
            id
          }
        }
      }
      settings @include(if: $planning) {
        cyclesEnabled
        issueEstimationType
        triageEnabled
      }
    }
    issueLabels(first: 20) @include(if: $issueLabels) {
      edges {
        node {
          id
        }
      }
      pageInfo {
        hasNextPage
      }
    }
    projectLabels(first: 20) @include(if: $projectLabels) {
      edges {
        node {
          id
        }
      }
      pageInfo {
        hasNextPage
      }
    }
  }
`);

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/settings/",
)({
  component: SettingsIndex,
  beforeLoad: () => ({ title: t("workspace:settings.title") }),
});

function SettingsIndex() {
  const { t } = useTranslation();
  const ability = useAbility();
  const workspace = useSelectedWorkspaceContext();
  const scales = useEstimateScales();
  const access = {
    issueLabels: ability.can("read", "IssueLabel"),
    projectLabels: ability.can("read", "ProjectLabel"),
    issueStatuses: ability.can("read", "IssueStatus"),
    projectStatuses: ability.can("read", "ProjectStatus"),
    planning: ability.can("read", "Cycle"),
  };
  const { data } = useQuery(overview, {
    context: workspaceRequest(workspace.slug),
    fetchPolicy: "no-cache",
    variables: access,
    skip: !Object.values(access).some(Boolean),
  });
  const summary =
    data?.currentWorkspace?.id === workspace.id ? data : undefined;
  const settings = summary?.currentWorkspace?.settings;
  function labels(connection?: {
    edges: Array<unknown>;
    pageInfo: { hasNextPage: boolean };
  }) {
    if (!connection) return;
    return connection.pageInfo.hasNextPage
      ? connection.edges.length + "+"
      : t("workspace:settings.labels", { count: connection.edges.length });
  }
  function statuses(connection?: { edges: Array<unknown> }) {
    return (
      connection &&
      t("workspace:settings.statuses", { count: connection.edges.length })
    );
  }
  const groups = [
    {
      label: t("workspace:title"),
      entries: [
        {
          title: t("workspace:settings.general"),
          description: t("workspace:settings.description"),
          icon: Settings,
          to: "/workspaces/$workspaceSlug/settings/general",
          visible: true,
          value: undefined,
        },
        {
          title: t("workspace-member:title"),
          description: t("workspace-member:description"),
          icon: Users,
          to: "/workspaces/$workspaceSlug/settings/members",
          visible: ability.can("read", "WorkspaceMember"),
          value: undefined,
        },
        {
          title: t("common:jobs.title"),
          description: t("common:jobs.description"),
          icon: History,
          to: "/workspaces/$workspaceSlug/settings/jobs",
          visible: true,
          value: undefined,
        },
        {
          title: t("api-key:title"),
          description: t("api-key:description"),
          icon: KeyRound,
          to: "/workspaces/$workspaceSlug/settings/api-keys",
          visible: ability.can("read", "WorkspaceApiKey"),
          value: undefined,
        },
        {
          title: t("agent:skills.title"),
          description: t("agent:skills.description"),
          icon: BookOpen,
          to: "/workspaces/$workspaceSlug/settings/agent-skills",
          visible: ability.can("read", "AgentSkill"),
          value: undefined,
        },
      ],
    },
    {
      label: t("issue:title"),
      entries: [
        {
          title: t("issue:label_settings.title"),
          description: t("issue:label_settings.hint"),
          icon: Tags,
          to: "/workspaces/$workspaceSlug/settings/issue-labels",
          visible: access.issueLabels,
          value: labels(summary?.issueLabels),
        },
        {
          title: t("issue:status_settings.title"),
          description: t("issue:status_settings.hint"),
          icon: StatusSettingsIcon,
          to: "/workspaces/$workspaceSlug/settings/issue-statuses",
          visible: access.issueStatuses,
          value: statuses(summary?.currentWorkspace?.issueStatuses),
        },
        {
          title: t("issue:estimate.settings"),
          description: t("issue:estimate.description"),
          icon: CircleGauge,
          to: "/workspaces/$workspaceSlug/settings/estimates",
          visible: access.planning,
          value: settings && scales[settings.issueEstimationType],
        },
      ],
    },
    {
      label: t("project:title"),
      entries: [
        {
          title: t("project:label_settings.title"),
          description: t("project:label_settings.hint"),
          icon: Tags,
          to: "/workspaces/$workspaceSlug/settings/project-labels",
          visible: access.projectLabels,
          value: labels(summary?.projectLabels),
        },
        {
          title: t("project:status_settings.title"),
          description: t("project:status_settings.hint"),
          icon: StatusSettingsIcon,
          to: "/workspaces/$workspaceSlug/settings/project-statuses",
          visible: access.projectStatuses,
          value: statuses(summary?.currentWorkspace?.projectStatuses),
        },
      ],
    },
    {
      label: t("workspace:settings.workflows"),
      entries: [
        {
          title: t("issue:triage_settings.title"),
          description: t("issue:triage_settings.description"),
          icon: Inbox,
          to: "/workspaces/$workspaceSlug/settings/triage",
          visible: access.planning,
          value:
            settings &&
            (settings.triageEnabled
              ? t("workspace:settings.on")
              : t("workspace:settings.off")),
        },
        {
          title: t("cycle:settings.title"),
          description: t("cycle:settings.description"),
          icon: CircleDashed,
          to: "/workspaces/$workspaceSlug/settings/cycles",
          visible: access.planning,
          value:
            settings &&
            (settings.cyclesEnabled
              ? t("workspace:settings.on")
              : t("workspace:settings.off")),
        },
      ],
    },
  ] as const;

  return (
    <Page
      variant="compact"
      title={t("workspace:settings.title")}
      description={t("workspace:settings.overview_description")}
    >
      <PageLayout>
        {groups.map(({ label, entries }) => {
          const links = entries.filter((entry) => entry.visible);
          if (!links.length) return null;
          return (
            <PageLayoutSection key={label} title={label}>
              <Card flush>
                <List aria-label={label}>
                  {links.map(
                    ({ title, description, value, icon: Icon, to }) => (
                      <ListItem
                        key={to}
                        render={
                          <Link
                            to={to}
                            params={{ workspaceSlug: workspace.slug }}
                            aria-label={title}
                            aria-describedby={
                              value ? to + " " + to + "-value" : to
                            }
                          />
                        }
                        icon={<Icon aria-hidden="true" />}
                        description={<span id={to}>{description}</span>}
                        actions={
                          <ListItemValue id={to + "-value"}>
                            {value}
                          </ListItemValue>
                        }
                      >
                        {title}
                      </ListItem>
                    ),
                  )}
                </List>
              </Card>
            </PageLayoutSection>
          );
        })}
      </PageLayout>
    </Page>
  );
}
