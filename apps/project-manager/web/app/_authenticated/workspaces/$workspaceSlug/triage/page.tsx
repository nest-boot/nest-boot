import { useMutation } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
import { Inbox, Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { filter, map } from "rxjs";
import { triageSearchSchema } from "@/schemas/triage-search-schema.js";
import { FormDialog } from "@/components/form/form-dialog.js";
import {
  Card,
  CardContent,
  CardFooter,
} from "@/components/thread-ui/card/index.js";
import { useIsMobile } from "@/hooks/use-mobile.js";
import {
  DataTable,
  createDataTableColumnHelper,
} from "@/components/thread-ui/data-table/index.js";
import {
  ListEmpty,
  ListReadError,
  QueryReadError,
} from "@/components/query-feedback.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";
import { useListSort } from "@/hooks/use-list-sort.js";
import { DataFilter } from "@/components/thread-ui/data-filter/index.js";

import { Link } from "@/components/link.js";
import { Input } from "@/components/thread-ui/input/index.js";
import { Page } from "@/components/thread-ui/page/index.js";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout/index.js";
import { useAbility } from "@/contexts/ability-context.js";
import { graphql } from "@/gql/index.js";
import {
  unsetPriority,
  usePriorityOptions,
} from "../hooks/use-priority-options.js";
import { issueFilter } from "../components/saved-view-value.js";
import { useWorkspaceDataView } from "../hooks/use-workspace-data-view.js";
import { IssueTitle } from "../issues/components/issue-title.js";
import {
  formValue,
  useFormRequest,
  workspaceRequest,
} from "../components/workspace-form.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context.js";
import { useIssueStatusName } from "../issues/components/use-issue-status-name.js";
import { useIssueStatusOptions } from "../issues/components/use-issue-status-options.js";
import { TriageActions } from "./triage-actions.js";
import type { WorkspaceTriageQuery } from "@/gql/graphql.js";

const inboxQuery = graphql(`
  query WorkspaceTriage(
    $view: IssueTriageView!
    $after: String
    $filter: IssueFilter
    $query: String
    $orderBy: IssueOrder!
  ) {
    selectedWorkspace {
      id
      workflowSettings {
        triageEnabled
        triageRequirePriority
      }
    }
    issues(
      triage: $view
      first: 20
      after: $after
      orderBy: $orderBy
      filter: $filter
      query: $query
    ) {
      edges {
        node {
          id
          number
          title
          priority
          triageSnoozedUntil
          status {
            id
            name
            type
          }
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
    ready: issuesCount(triage: READY, query: $query, filter: $filter) {
      count
      precision
    }
    snoozed: issuesCount(triage: SNOOZED, query: $query, filter: $filter) {
      count
      precision
    }
  }
`);

const issueSubmitToTriageMutation = graphql(`
  mutation IssueSubmitToTriage($title: String!, $statusId: ID!) {
    issueCreate(input: { title: $title, statusId: $statusId }) {
      id
    }
  }
`);

type TriageIssue = WorkspaceTriageQuery["issues"]["edges"][number]["node"];
type TriageMeta = Omit<WorkspaceTriageQuery, "issues"> & { pollError?: Error };
const helper = createDataTableColumnHelper<TriageIssue>();

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/triage/",
)({ validateSearch: triageSearchSchema, component: TriagePage });

function TriagePage() {
  const { t } = useTranslation("issue");
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();

  if (!(ability.can("read", "Issue") && ability.can("read", "IssueStatus")))
    return (
      <Page
        variant="full"
        title={t("status.triage")}
        description={t("triage.description")}
      >
        <p>{t("read_denied")}</p>
      </Page>
    );
  return <WorkspaceTriage key={workspace.id} />;
}

function WorkspaceTriage() {
  const mobile = useIsMobile();
  const { t, i18n } = useTranslation("issue");
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
  const sort = useListSort(["NUMBER", "PRIORITY", "CREATED_AT"]);
  const statusName = useIssueStatusName();
  const context = workspaceRequest(workspace.slug);
  const priority = usePriorityOptions();
  const [creating, setCreating] = useState(false);
  const { statusOptions, workspaceIssueStatuses } = useIssueStatusOptions(
    workspace.slug,
    !creating,
  );
  const triageId = statusOptions.find(({ type }) => type === "TRIAGE")?.value;
  const { pending, failed, submit } = useFormRequest();
  const [issueSubmitToTriage] = useMutation(issueSubmitToTriageMutation, {
    context,
  });
  const format = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: workspace.timezone,
  });
  function queueName(label: string, result?: WorkspaceTriageQuery["ready"]) {
    return result
      ? `${label} (${result.count}${result.precision === "AT_LEAST" ? "+" : ""})`
      : label;
  }
  const list = useWorkspaceDataView<
    ReturnType<typeof triageSearchSchema.parse>,
    TriageIssue,
    TriageMeta
  >({
    resource: "TRIAGE",
    route: Route,
    search: { placeholder: t("list.search"), maxLength: 240 },
    sort,
    viewsDisabled: creating,
    filters: [
      {
        type: "select",
        field: "priority",
        label: priority.label,
        options: priority.options.filter(
          ({ value }) => value !== unsetPriority,
        ),
        operators: ["$in"],
      },
    ],
    presets: (value) => [
      { id: "ready", name: t("triage.ready"), value },
      {
        id: "snoozed",
        name: t("triage.snoozed"),
        value: { ...value, filter: { snoozed: true } },
      },
    ],
    request(
      client,
      { context, fetchPolicy, variables: { query, orderBy, after } },
      search,
    ) {
      const priorityFilter = search.filter?.priority;
      let latest: WorkspaceTriageQuery | undefined;
      return client
        .watchQuery({
          query: inboxQuery,
          context,
          fetchPolicy,
          variables: {
            query,
            orderBy,
            after,
            view: search.filter?.snoozed ? "SNOOZED" : "READY",
            filter: priorityFilter
              ? issueFilter({ priority: priorityFilter })
              : undefined,
          },
          pollInterval: 30_000,
        })
        .pipe(
          filter((result) => !result.loading),
          map(({ data, error, dataState }) => {
            // A failed poll must leave the draft mounted and the next poll scheduled.
            if (!error && dataState === "complete") latest = data;
            if (!latest) throw error ?? new Error("Missing triage response");
            const { issues, ...meta } = latest;
            return { ...issues, meta: { ...meta, pollError: error } };
          }),
        );
    },
    getColumns: () =>
      helper.columns([
        helper.column("title", {
          listSlot: "title",
          header: t("field.title"),
          size: 300,
          render: (props, { row }) => (
            <div {...props}>
              <IssueTitle issue={row.original} />
            </div>
          ),
        }),
        helper.column("status", {
          header: t("common:field.status"),
          size: 140,
          render: (props, { row: { original: issue } }) => (
            <div {...props}>
              {statusName(issue.status)}
              {view === "SNOOZED" && issue.triageSnoozedUntil && (
                <time
                  className="text-muted-foreground block text-xs"
                  dateTime={issue.triageSnoozedUntil}
                >
                  {t("triage.returns", {
                    time: format.format(new Date(issue.triageSnoozedUntil)),
                    zone: workspace.timezone,
                  })}
                </time>
              )}
            </div>
          ),
        }),
        helper.column("review", {
          field: null,
          header: t("status.triage"),
          size: mobile ? 300 : 426,
          hidden: !ability.can("update", "Issue"),
          render: (props, { row }) => (
            <div {...props}>
              <TriageActions
                issueNumber={row.original.number}
                issueId={row.original.id}
                needsPriority={
                  !!inbox?.selectedWorkspace?.workflowSettings
                    ?.triageRequirePriority && row.original.priority == null
                }
                snoozed={view === "SNOOZED"}
                refresh={refresh}
              />
            </div>
          ),
        }),
      ]),
  });
  const { meta: inbox, loading, refresh } = list;
  const error = list.error ?? inbox?.pollError;
  const view = list.routeSearch.filter?.snoozed ? "SNOOZED" : "READY";
  const enabled = inbox?.selectedWorkspace?.workflowSettings?.triageEnabled;
  if (error && !enabled && !creating)
    return (
      <Page variant="full" title={t("status.triage")}>
        <QueryReadError retry={refresh} />
      </Page>
    );
  if (!inbox && !creating)
    return (
      <Page
        variant="full"
        title={t("status.triage")}
        description={t("triage.description")}
      >
        <p role="status">{t("common:query.loading")}</p>
      </Page>
    );
  if (inbox && !enabled) {
    return (
      <Page
        variant="full"
        title={t("status.triage")}
        description={t("triage.description")}
      >
        <PageLayout>
          <PageLayoutSection>
            <div className="max-w-2xl">
              <Card>
                <CardContent>
                  <p>{t("triage.setup")}</p>
                </CardContent>
                {ability.can("read", "Cycle") && (
                  <CardFooter>
                    <Link
                      className="text-sm underline"
                      to="/workspaces/$workspaceSlug/settings/triage"
                      params={{ workspaceSlug: workspace.slug }}
                    >
                      {t("triage_settings.title")}
                    </Link>
                  </CardFooter>
                )}
              </Card>
            </div>
          </PageLayoutSection>
        </PageLayout>
      </Page>
    );
  }

  const { views } = list.filterProps;
  return (
    <Page
      variant="full"
      title={t("status.triage")}
      description={t("triage.description")}
      primaryAction={
        ability.can("create", "Issue") && !creating
          ? {
              label: t("common:action.create"),
              icon: <Plus />,
              onAction: () => setCreating(true),
            }
          : undefined
      }
    >
      <PageLayout>
        <PageLayoutSection>
          {creating && (
            <FormDialog
              title={t("triage.submit")}
              submitLabel={t("triage.submit")}
              disabled={!triageId}
              onCancel={() => setCreating(false)}
              pending={pending}
              onSubmit={(event) =>
                triageId &&
                void submit(event, async (values) => {
                  await issueSubmitToTriage({
                    variables: {
                      title: formValue(values, "title"),
                      statusId: triageId,
                    },
                  });
                  setCreating(false);
                  if (view !== "READY") await list.visit({});
                  else
                    await refreshAfterMutation(
                      () => list.refresh({ firstPage: true }),
                      { retryInPage: true },
                    );
                })
              }
            >
              <div className="space-y-3">
                <Input
                  name="title"
                  label={t("field.title")}
                  maxLength={240}
                  required
                  disabled={pending}
                />
                {workspaceIssueStatuses.error && (
                  <QueryReadError retry={workspaceIssueStatuses.refetch} />
                )}
                {failed && <p role="alert">{t("save_failed")}</p>}
              </div>
            </FormDialog>
          )}
          <Card>
            <CardContent>
              <div className="space-y-4">
                <DataFilter
                  {...list.filterProps}
                  views={
                    views && {
                      ...views,
                      presets: views.presets?.map((preset) => ({
                        ...preset,
                        name: queueName(
                          preset.name,
                          preset.id === "ready" ? inbox?.ready : inbox?.snoozed,
                        ),
                      })),
                    }
                  }
                />
                {list.feedback}
                {error ? (
                  <ListReadError error={error} retry={refresh} />
                ) : list.data.length === 0 ? (
                  <ListEmpty
                    filtered={list.filtered}
                    icon={<Inbox />}
                    title={
                      view === "READY"
                        ? t("triage.empty")
                        : t("triage.none_snoozed")
                    }
                  />
                ) : (
                  <div aria-busy={loading} inert={loading}>
                    <DataTable {...list.tableProps} />
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}
