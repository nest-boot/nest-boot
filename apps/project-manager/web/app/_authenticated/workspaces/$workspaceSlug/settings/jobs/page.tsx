import { useApolloClient } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
import { t } from "i18next";
import { useTranslation } from "react-i18next";
import { map, filter as where } from "rxjs";
import { ResourceCard } from "@/components/resource-card.js";
import { ResourceTable } from "@/components/resource-table.js";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout/index.js";
import { Page } from "@/components/thread-ui/page/index.js";
import { createDataTableColumnHelper } from "@/components/thread-ui/data-table/index.js";
import { StatusBadge } from "@/components/thread-ui/status-badge/index.js";
import { graphql } from "@/gql/index.js";
import { useDataView } from "@/hooks/use-data-view.js";
import { workspaceRequest } from "../../components/workspace-form.js";
import { useSettingsBreadcrumbActions } from "../settings-page.js";
import type { JobStatus, WorkspaceJobsQuery } from "@/gql/graphql.js";

const jobs = graphql(`
  query WorkspaceJobs(
    $after: String
    $first: Int!
    $filter: JobFilter
    $query: String
  ) {
    currentWorkspace {
      jobs(
        first: $first
        after: $after
        filter: $filter
        query: $query
        orderBy: { field: CREATED_AT, direction: DESC }
      ) {
        edges {
          node {
            id
            name
            queue
            createdAt
            status
            progress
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
  "/_authenticated/workspaces/$workspaceSlug/settings/jobs/",
)({
  beforeLoad: () => ({ title: t("common:jobs.title") }),
  component: JobsPage,
});

type Job = NonNullable<
  WorkspaceJobsQuery["currentWorkspace"]
>["jobs"]["edges"][number]["node"];
const columns = createDataTableColumnHelper<Job>();

function jobColor(status: JobStatus) {
  switch (status) {
    case "FAILED":
      return "red";
    case "COMPLETED":
      return "green";
    case "ACTIVE":
      return "blue";
    default:
      return "gray";
  }
}

function JobsPage() {
  const { t, i18n } = useTranslation("common");
  const client = useApolloClient();
  const { selectedWorkspace: workspace, currentWorkspaceMember } =
    Route.useRouteContext();
  const breadcrumbs = useSettingsBreadcrumbActions();
  const statuses: Record<JobStatus, string> = {
    WAITING: t("jobs.waiting"),
    PRIORITIZED: t("jobs.prioritized"),
    ACTIVE: t("jobs.active"),
    DELAYED: t("jobs.delayed"),
    WAITING_CHILDREN: t("jobs.children"),
    UNKNOWN: t("jobs.unknown"),
    COMPLETED: t("jobs.completed"),
    FAILED: t("jobs.failed"),
  };
  const dates = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    dateStyle: "medium",
    timeStyle: "medium",
    timeZone: workspace.timezone,
  });
  const view = useDataView<Job>({
    scopeKey: [workspace.id, currentWorkspaceMember.id, i18n.resolvedLanguage],
    search: { placeholder: t("jobs.search"), maxLength: 240 },
    filters: [
      {
        field: "queue",
        type: "input",
        label: t("jobs.queue"),
        operators: ["$eq", "$ne"],
      },
      {
        field: "status",
        type: "select",
        label: t("field.status"),
        operators: ["$in"],
        options: Object.entries(statuses).map(([key, label]) => ({
          value: key.toLowerCase().replace("_", "-"),
          label,
        })),
      },
    ],
    columns: columns.columns([
      columns.column("name", {
        listSlot: "title",
        header: t("field.name"),
        size: 220,
        render: (props, { row: { original: job } }) => (
          <span {...props} title={job.id}>
            {job.name}
          </span>
        ),
      }),
      columns.column("queue", {
        header: t("jobs.queue"),
        size: 120,
      }),
      columns.column("status", {
        header: t("field.status"),
        size: 180,
        render: (props, { row: { original: job } }) => (
          <StatusBadge
            {...props}
            color={jobColor(job.status)}
            progress={job.queue === "bulk" ? job.progress : undefined}
            tooltip={
              job.queue !== "bulk" && job.progress != null
                ? `${t("jobs.progress")} ${job.progress}`
                : undefined
            }
          >
            {statuses[job.status]}
          </StatusBadge>
        ),
      }),
      columns.column("createdAt", {
        header: t("field.created_at"),
        size: 210,
        render: (props, { getValue }) => (
          <time {...props} dateTime={getValue()}>
            {dates.format(new Date(getValue()))}
          </time>
        ),
      }),
    ]),
    request({ first, after, filter, query, signal }) {
      let pending = false;
      return client
        .watchQuery({
          query: jobs,
          context: {
            ...workspaceRequest(workspace.slug),
            queryDeduplication: false,
            fetchOptions: { signal },
          },
          fetchPolicy: "no-cache",
          variables: { first, after, filter, query: query || undefined },
          pollInterval: 3000,
          skipPollAttempt: () => !pending || document.hidden,
        })
        .pipe(
          where((result) => !result.loading),
          map(({ data, dataState, error }) => {
            if (error || dataState !== "complete" || !data.currentWorkspace)
              throw error ?? new Error("Missing jobs response");
            const rows = data.currentWorkspace.jobs.edges.map(
              (edge) => edge.node,
            );
            pending = rows.some(
              (job) =>
                job.status !== "COMPLETED" &&
                job.status !== "FAILED" &&
                job.status !== "UNKNOWN",
            );
            return {
              data: rows,
              pageInfo: data.currentWorkspace.jobs.pageInfo,
            };
          }),
        );
    },
  });
  return (
    <Page
      title={t("jobs.title")}
      variant="default"
      breadcrumbActions={breadcrumbs}
      secondaryActions={[
        {
          label: t("jobs.refresh"),
          disabled: view.loading,
          onAction: () => void view.retry().catch(() => undefined),
        },
      ]}
    >
      <PageLayout>
        <PageLayoutSection>
          <ResourceCard>
            <ResourceTable
              label={t("jobs.title")}
              view={view}
              empty={t("jobs.empty")}
            />
          </ResourceCard>
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}
