import { z } from "zod";
import { useMutation, useQuery } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
import { Inbox, Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ListReadError, QueryReadError } from "@/components/query-feedback.js";
import { Empty } from "@/components/thread-ui/empty/index.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";
import { useListSort } from "@/hooks/use-list-sort.js";
import { DataFilter } from "@/components/thread-ui/data-filter/index.js";
import { getListSearch } from "@/lib/graphql-connection.js";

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
import { ConnectionNavigation } from "../components/connection-navigation";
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
      <Page title={t("status_triage")} description={t("triage.description")}>
        <p>{t("read_denied")}</p>
      </Page>
    );
  return <WorkspaceTriage key={workspace.id} />;
}

function WorkspaceTriage() {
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
      <Page title={t("status_triage")}>
        <QueryReadError retry={refresh} />
      </Page>
    );
  if (!inbox)
    return (
      <Page title={t("status_triage")} description={t("triage.description")}>
        <p role="status">{t("loading")}</p>
      </Page>
    );
  if (!enabled) {
    return (
      <Page title={t("status_triage")} description={t("triage.description")}>
        <div className="space-y-3 rounded-md border p-4">
          <p>{t("triage.setup")}</p>
          {ability.can("write", "IssueStatus") && (
            <Button
              loading={enabling.loading}
              onClick={() =>
                void workspaceTriageEnable()
                  .then(() =>
                    refreshAfterMutation(refresh, { retryInPage: true }),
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
      </Page>
    );
  }

  const { edges, pageInfo } = inbox.issues;
  return (
    <Page
      title={t("status_triage")}
      description={t("triage.description")}
      primaryAction={
        ability.can("create", "Issue") && !creating
          ? {
              label: t("new_issue"),
              icon: <Plus />,
              onAction: () => setCreating(true),
            }
          : undefined
      }
    >
      <PageLayout>
        <PageLayoutSection>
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
                placeholder: t("search_issues"),
                "aria-label": t("search_issues"),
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
            {creating && (
              <form
                className="space-y-3 rounded-md border p-4"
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
                <Input
                  name="title"
                  label={t("issue_title")}
                  maxLength={240}
                  required
                  disabled={pending}
                />
                {failed && <p role="alert">{t("save_failed")}</p>}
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
                    {t("cancel")}
                  </Button>
                </div>
              </form>
            )}
            {error ? (
              <ListReadError error={error} retry={refresh} />
            ) : !data ? (
              <p role="status">{t("loading")}</p>
            ) : edges.length === 0 ? (
              <Empty
                icon={<Inbox />}
                title={
                  view === "READY"
                    ? t("triage.empty")
                    : t("triage.none_snoozed")
                }
              />
            ) : (
              <ul className="divide-y rounded-md border">
                {edges.map(({ node }) => (
                  <li
                    key={node.id}
                    className="flex flex-wrap items-center gap-3 p-3 text-sm"
                  >
                    <div className="min-w-0 flex-1 basis-60 space-y-1">
                      <Link
                        className="font-medium wrap-break-word hover:underline"
                        to="/workspaces/$workspaceSlug/issues/$issueId"
                        params={{
                          workspaceSlug: workspace.slug,
                          issueId: node.id,
                        }}
                      >
                        #{node.number} · {node.title}
                      </Link>
                      <div className="text-muted-foreground flex flex-wrap gap-2 text-xs">
                        {statusName(node.status)}
                        {view === "SNOOZED" && node.triageSnoozedUntil && (
                          <time dateTime={node.triageSnoozedUntil}>
                            {t("triage.returns", {
                              time: format.format(
                                new Date(node.triageSnoozedUntil),
                              ),
                              zone: workspace.timezone,
                            })}
                          </time>
                        )}
                      </div>
                    </div>
                    {ability.can("update", "Issue") && (
                      <TriageActions
                        issueId={node.id}
                        snoozed={view === "SNOOZED"}
                        refresh={refresh}
                      />
                    )}
                  </li>
                ))}
              </ul>
            )}
            {data && (
              <ConnectionNavigation
                cursors={cursors}
                setCursors={setCursors}
                pageInfo={pageInfo}
              />
            )}
          </div>
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}
