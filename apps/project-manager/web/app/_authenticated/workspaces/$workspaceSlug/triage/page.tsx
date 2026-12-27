import { z } from "zod";
import { useMutation, useQuery } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
import { Inbox, Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { getListSearch, hasListFilters } from "@/lib/graphql-connection.js";
import { InlineEditor } from "@/components/form/inline-editor.js";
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

import { Link } from "@/components/link";
import { Button } from "@/components/thread-ui/button";
import { Input } from "@/components/thread-ui/input";
import { Page } from "@/components/thread-ui/page";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout";
import { useAbility } from "@/contexts/ability-context";
import { graphql } from "@/gql";
import { IssueTitle } from "../issues/components/issue-title.js";
import { connectionPagination } from "../components/connection-navigation";
import {
  formValue,
  useFormRequest,
  workspaceRequest,
} from "../components/workspace-form";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import { useIssueStatusName } from "../issues/components/use-issue-status-name";
import { TriageActions } from "./triage-actions";
import type { IssueTriageView } from "@/gql/graphql";

const inboxQuery = graphql(`
  query WorkspaceTriage(
    $view: IssueTriageView!
    $after: String
    $query: String
    $orderBy: IssueOrder!
  ) {
    selectedWorkspace {
      id
      issueStatuses(first: 50) {
        edges {
          node {
            id
            type
            archivedAt
          }
        }
      }
    }
    issues(
      triage: $view
      first: 20
      after: $after
      orderBy: $orderBy
      query: $query
    ) {
      edges {
        node {
          id
          number
          title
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
    ready: issuesCount(triage: READY, query: $query) {
      count
      precision
    }
    snoozed: issuesCount(triage: SNOOZED, query: $query) {
      count
      precision
    }
  }
`);

const workspaceTriageEnableMutation = graphql(`
  mutation WorkspaceTriageEnable {
    issueStatusCreate(input: { type: TRIAGE, name: "Triage" }) {
      id
    }
  }
`);

const issueSubmitToTriageMutation = graphql(`
  mutation IssueSubmitToTriage($title: String!) {
    issueCreate(input: { title: $title }) {
      id
    }
  }
`);

const triageSearchSchema = z.object({
  query: z.string().trim().max(240).optional(),
  orderBy: z
    .object({
      field: z.enum(["NUMBER", "PRIORITY", "CREATED_AT"]),
      direction: z.enum(["ASC", "DESC"]),
    })
    .default({ field: "NUMBER", direction: "ASC" }),
});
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
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const sort = useListSort(["NUMBER", "PRIORITY", "CREATED_AT"]);
  const statusName = useIssueStatusName();
  const context = workspaceRequest(workspace.slug);
  const [view, setView] = useState<IssueTriageView>("READY");
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [creating, setCreating] = useState(false);
  const { pending, failed, submit } = useFormRequest();
  const [workspaceTriageEnable, enabling] = useMutation(
    workspaceTriageEnableMutation,
    {
      context,
    },
  );
  const [issueSubmitToTriage] = useMutation(issueSubmitToTriageMutation, {
    context,
  });
  const { data, previousData, error, refetch } = useQuery(inboxQuery, {
    context,
    variables: { ...search, view, after: cursors.at(-1) },
    fetchPolicy: "no-cache",
    pollInterval: 30_000,
  });
  const format = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: workspace.timezone,
  });
  async function refresh() {
    await refetch();
  }
  function selectView(next: IssueTriageView) {
    setView(next);
    setCursors([null]);
  }

  const inbox = data ?? previousData;
  const enabled = inbox?.selectedWorkspace?.issueStatuses.edges.some(
    ({ node }) => node.type === "TRIAGE" && !node.archivedAt,
  );
  if (error && !enabled)
    return (
      <Page variant="full" title={t("status.triage")}>
        <QueryReadError retry={refresh} />
      </Page>
    );
  if (!inbox)
    return (
      <Page
        variant="full"
        title={t("status.triage")}
        description={t("triage.description")}
      >
        <p role="status">{t("common:query.loading")}</p>
      </Page>
    );
  if (!enabled) {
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
                <CardFooter>
                  <div className="flex flex-wrap items-center gap-3">
                    {ability.can("write", "IssueStatus") && (
                      <Button
                        loading={enabling.loading}
                        onClick={() =>
                          void workspaceTriageEnable()
                            .then(() =>
                              refreshAfterMutation(refresh, {
                                retryInPage: true,
                              }),
                            )
                            .catch(() => undefined)
                        }
                      >
                        {t("triage.enable")}
                      </Button>
                    )}
                    {enabling.error && (
                      <p role="alert">{t("status_settings.save_failed")}</p>
                    )}
                    <div>
                      <Link
                        className="text-sm underline"
                        to="/workspaces/$workspaceSlug/issue-statuses"
                        params={{ workspaceSlug: workspace.slug }}
                      >
                        {t("status_settings.title")}
                      </Link>
                    </div>
                  </div>
                </CardFooter>
              </Card>
            </div>
          </PageLayoutSection>
        </PageLayout>
      </Page>
    );
  }

  const { edges, pageInfo } = inbox.issues;
  const rows = edges.map(({ node }) => node);
  const helper = createDataTableColumnHelper<(typeof rows)[number]>();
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
            <InlineEditor
              pending={pending}
              className="max-w-2xl"
              onSubmit={(event) =>
                void submit(event, async (values) => {
                  await issueSubmitToTriage({
                    variables: { title: formValue(values, "title") },
                  });
                  setCreating(false);
                  if (view === "READY" && cursors.length === 1)
                    await refreshAfterMutation(refresh, {
                      retryInPage: true,
                    });
                  else selectView("READY");
                })
              }
            >
              <Card>
                <CardContent>
                  <div className="space-y-3">
                    <Input
                      name="title"
                      label={t("field.title")}
                      maxLength={240}
                      required
                      disabled={pending}
                    />
                    {failed && <p role="alert">{t("save_failed")}</p>}
                  </div>
                </CardContent>
                <CardFooter>
                  <div className="flex gap-2">
                    <Button type="submit" loading={pending}>
                      {t("triage.submit")}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={pending}
                      onClick={() => setCreating(false)}
                    >
                      {t("common:action.cancel")}
                    </Button>
                  </div>
                </CardFooter>
              </Card>
            </InlineEditor>
          )}
          <Card>
            <CardContent>
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant={view === "READY" ? "secondary" : "ghost"}
                    aria-pressed={view === "READY"}
                    onClick={() => selectView("READY")}
                  >
                    {t("triage.ready")} ({inbox.ready.count}
                    {inbox.ready.precision === "AT_LEAST" && "+"})
                  </Button>
                  <Button
                    variant={view === "SNOOZED" ? "secondary" : "ghost"}
                    aria-pressed={view === "SNOOZED"}
                    onClick={() => selectView("SNOOZED")}
                  >
                    {t("triage.snoozed")} ({inbox.snoozed.count}
                    {inbox.snoozed.precision === "AT_LEAST" && "+"})
                  </Button>
                </div>
                <DataFilter
                  loading={!data && !error}
                  filters={[]}
                  sort={sort}
                  value={{
                    query: search.query ?? "",
                    orderBy: search.orderBy,
                    filter: {},
                  }}
                  search={{
                    placeholder: t("list.search"),
                    "aria-label": t("list.search"),
                    maxLength: 240,
                  }}
                  onChange={(value) => {
                    setCursors([null]);
                    void navigate({
                      replace: true,
                      search: getListSearch(triageSearchSchema, value),
                    });
                  }}
                />
                {error ? (
                  <ListReadError error={error} retry={refresh} />
                ) : !data ? (
                  <p role="status">{t("common:query.loading")}</p>
                ) : edges.length === 0 ? (
                  <ListEmpty
                    filtered={hasListFilters(search)}
                    icon={<Inbox />}
                    title={
                      view === "READY"
                        ? t("triage.empty")
                        : t("triage.none_snoozed")
                    }
                  />
                ) : (
                  <DataTable
                    data={rows}
                    columns={helper.columns([
                      helper.column("title", {
                        listSlot: "primary",
                        header: t("field.title"),
                        size: 300,
                        render: (props, { row }) => (
                          <div {...props}>
                            <IssueTitle issue={row.original} />
                          </div>
                        ),
                      }),
                      helper.column("status", {
                        listSlot: "inline",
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
                                  time: format.format(
                                    new Date(issue.triageSnoozedUntil),
                                  ),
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
                              issueId={row.original.id}
                              snoozed={view === "SNOOZED"}
                              refresh={refresh}
                            />
                          </div>
                        ),
                      }),
                    ])}
                    pagination={connectionPagination({
                      cursors,
                      setCursors,
                      pageInfo,
                    })}
                  />
                )}
              </div>
            </CardContent>
          </Card>
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}
