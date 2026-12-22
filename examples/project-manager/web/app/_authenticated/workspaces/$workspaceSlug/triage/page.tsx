import { useMutation, useQuery } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
import { Inbox, Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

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
import { createAbilitySubject } from "@/lib/ability";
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
  query WorkspaceTriage($view: IssueTriageView!, $after: String) {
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
      orderBy: { field: NUMBER, direction: ASC }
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
    ready: issuesCount(triage: READY) {
      count
      precision
    }
    snoozed: issuesCount(triage: SNOOZED) {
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

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/triage/",
)({ component: TriagePage });

function TriagePage() {
  const { t } = useTranslation("issue");
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();

  return (
    <Page title={t("status_triage")} description={t("triage.description")}>
      <PageLayout>
        <PageLayoutSection>
          {ability.can("read", "Issue") &&
          ability.can("read", "IssueStatus") ? (
            <WorkspaceTriage key={workspace.id} />
          ) : (
            <p>{t("read_denied")}</p>
          )}
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}

function WorkspaceTriage() {
  const { t, i18n } = useTranslation("issue");
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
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
  const { data, error, refetch } = useQuery(inboxQuery, {
    context,
    variables: { view, after: cursors.at(-1) },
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

  if (error) {
    return (
      <div role="alert">
        <p>{t("load_failed")}</p>
        <Button
          variant="outline"
          onClick={() => void refresh().catch(() => undefined)}
        >
          {t("retry")}
        </Button>
      </div>
    );
  }
  if (!data) return <p role="status">{t("loading")}</p>;
  const enabled = data.selectedWorkspace?.issueStatuses.edges.some(
    ({ node }) => node.type === "TRIAGE" && !node.archivedAt,
  );
  if (!enabled) {
    return (
      <div className="space-y-3 rounded-md border p-4">
        <p>{t("triage.setup")}</p>
        {ability.can(
          "update",
          createAbilitySubject("Workspace", workspace),
        ) && (
          <Button
            loading={enabling.loading}
            onClick={() =>
              void workspaceTriageEnable()
                .then(refresh)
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
    );
  }

  const { edges, pageInfo } = data.issues;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant={view === "READY" ? "secondary" : "ghost"}
          aria-pressed={view === "READY"}
          onClick={() => selectView("READY")}
        >
          {t("triage.ready")} ({data.ready.count}
          {data.ready.precision === "AT_LEAST" && "+"})
        </Button>
        <Button
          variant={view === "SNOOZED" ? "secondary" : "ghost"}
          aria-pressed={view === "SNOOZED"}
          onClick={() => selectView("SNOOZED")}
        >
          {t("triage.snoozed")} ({data.snoozed.count}
          {data.snoozed.precision === "AT_LEAST" && "+"})
        </Button>
        {ability.can("create", "Issue") && !creating && (
          <Button onClick={() => setCreating(true)}>
            <Plus />
            {t("new_issue")}
          </Button>
        )}
      </div>
      {creating && (
        <form
          className="space-y-3 rounded-md border p-4"
          onSubmit={(event) =>
            void submit(event, async (values) => {
              await issueSubmitToTriage({
                variables: { title: formValue(values, "title") },
              });
              setCreating(false);
              if (view === "READY" && cursors.length === 1) await refresh();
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
      {edges.length === 0 ? (
        <div className="text-muted-foreground flex items-center gap-2 rounded-md border p-4 text-sm">
          <Inbox className="size-4" />
          {view === "READY" ? t("triage.empty") : t("triage.none_snoozed")}
        </div>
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
                  params={{ workspaceSlug: workspace.slug, issueId: node.id }}
                >
                  #{node.number} · {node.title}
                </Link>
                <div className="text-muted-foreground flex flex-wrap gap-2 text-xs">
                  {statusName(node.status)}
                  {view === "SNOOZED" && node.triageSnoozedUntil && (
                    <time dateTime={node.triageSnoozedUntil}>
                      {t("triage.returns", {
                        time: format.format(new Date(node.triageSnoozedUntil)),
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
      <ConnectionNavigation
        cursors={cursors}
        setCursors={setCursors}
        pageInfo={pageInfo}
      />
    </div>
  );
}
