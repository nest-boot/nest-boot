import { useMutation, useQuery } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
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
import { WorkspaceDate } from "../components/workspace-date";
import {
  formValue,
  useFormRequest,
  workspaceRequest,
} from "../components/workspace-form";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import { useWorkspaceToday } from "../hooks/use-workspace-today";
import { useIssueStatusName } from "../issues/components/use-issue-status-name";
import { useCycles } from "./use-cycles";

const cyclesEnableMutation = graphql(`
  mutation CyclesEnable($input: CyclesEnableInput!) {
    cyclesEnable(input: $input) {
      id
    }
  }
`);

const cycleIssues = graphql(`
  query CycleIssues(
    $filter: IssueFilter!
    $completed: IssueFilter!
    $after: String
  ) {
    issues(first: 30, filter: $filter, after: $after) {
      edges {
        node {
          id
          number
          title
          estimate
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
    total: issuesCount(filter: $filter) {
      count
      precision
    }
    completed: issuesCount(filter: $completed) {
      count
      precision
    }
  }
`);

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/cycles/",
)({
  component: CyclesPage,
});

function CyclesPage() {
  const { t } = useTranslation("cycle");
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
  return (
    <Page title={t("title")}>
      <PageLayout>
        <PageLayoutSection>
          {ability.can("read", "Cycle") ? (
            <CycleSchedule key={workspace.id} />
          ) : (
            <p>{t("read_denied")}</p>
          )}
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}

function CycleSchedule() {
  const { t } = useTranslation("cycle");
  const ability = useAbility();
  const today = useWorkspaceToday();
  const workspace = useSelectedWorkspaceContext();
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [selectedId, setSelectedId] = useState<string>();
  const { data, loading, error, refetch } = useCycles(cursors.at(-1));
  const [cyclesEnable] = useMutation(cyclesEnableMutation, {
    context: workspaceRequest(workspace.slug),
  });
  const { submit, pending, failed } = useFormRequest();

  if (error) return <p role="alert">{t("load_failed")}</p>;
  if (loading || !data) return <p role="status">{t("loading")}</p>;
  const cycles = data.cycles.edges.map(({ node }) => node).reverse();
  if (!cycles.length) {
    if (!ability.can("update", createAbilitySubject("Workspace", workspace)))
      return <p>{t("disabled")}</p>;
    return (
      <form
        className="max-w-lg space-y-4 rounded-lg border p-5"
        onSubmit={(event) => {
          void submit(event, async (values) => {
            await cyclesEnable({
              variables: {
                input: {
                  startDate: formValue(values, "startDate"),
                  durationWeeks: Number(formValue(values, "durationWeeks")),
                },
              },
            });
            await refetch();
          });
        }}
      >
        <p className="text-sm">
          {t("setup", { timezone: workspace.timezone })}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            required
            type="date"
            name="startDate"
            label={t("first_day")}
            min={today}
            defaultValue={today}
          />
          <Input
            required
            type="number"
            name="durationWeeks"
            label={t("weeks")}
            min={1}
            max={8}
            step={1}
            defaultValue={2}
          />
        </div>
        {failed && <p role="alert">{t("enable_failed")}</p>}
        <Button type="submit" disabled={pending}>
          {t("enable")}
        </Button>
      </form>
    );
  }

  const selected =
    cycles.find((cycle) => cycle.id === selectedId) ??
    cycles.find((cycle) => !cycle.closedAt && cycle.endDate >= today) ??
    cycles[cycles.length - 1];
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <div className="space-y-2">
        {cycles.map((cycle) => (
          <Button
            variant={selected.id === cycle.id ? "secondary" : "outline"}
            type="button"
            key={cycle.id}
            className="grid h-auto w-full justify-stretch"
            aria-pressed={selected.id === cycle.id}
            onClick={() => setSelectedId(cycle.id)}
          >
            <span className="flex items-center justify-between gap-2">
              <span className="font-medium">
                {t("number", { number: cycle.number })}
              </span>
              <span className="text-muted-foreground text-xs">
                {cycle.closedAt || cycle.endDate < today
                  ? t("past")
                  : cycle.startDate > today
                    ? t("upcoming")
                    : t("current")}
              </span>
            </span>
            <span className="text-muted-foreground text-xs">
              <WorkspaceDate value={cycle.startDate} /> –{" "}
              <WorkspaceDate value={cycle.endDate} />
            </span>
          </Button>
        ))}
        <ConnectionNavigation
          cursors={cursors}
          setCursors={setCursors}
          pageInfo={data.cycles.pageInfo}
        />
      </div>
      {ability.can("read", "Issue") && ability.can("read", "IssueStatus") && (
        <CycleWork
          key={selected.id}
          id={selected.id}
          number={selected.number}
        />
      )}
    </div>
  );
}

function CycleWork({ id, number }: { id: string; number: number }) {
  const { t } = useTranslation("cycle");
  const workspace = useSelectedWorkspaceContext();
  const statusName = useIssueStatusName();
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const filter = { cycle_id: { $eq: id } };
  const { data, error, loading } = useQuery(cycleIssues, {
    context: workspaceRequest(workspace.slug),
    variables: {
      filter,
      completed: { ...filter, completed_at: { $ne: null } },
      after: cursors.at(-1),
    },
    fetchPolicy: "no-cache",
  });
  if (error) return <p role="alert">{t("load_failed")}</p>;
  if (loading || !data) return <p role="status">{t("loading")}</p>;
  const { completed, total, issues } = data;
  const progress = t("progress", {
    done:
      completed.precision === "AT_LEAST"
        ? `${completed.count}+`
        : completed.count,
    total: total.precision === "AT_LEAST" ? `${total.count}+` : total.count,
  });
  return (
    <section className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-medium">{t("number", { number })}</h2>
        <Link
          className="text-sm underline"
          to="/workspaces/$workspaceSlug/issues"
          params={{ workspaceSlug: workspace.slug }}
        >
          {t("manage")}
        </Link>
      </div>
      {!issues.edges.length ? (
        <p className="text-muted-foreground text-sm">{t("empty")}</p>
      ) : (
        <>
          <p className="text-muted-foreground text-sm">{progress}</p>
          {completed.precision === "EXACT" && total.precision === "EXACT" && (
            <progress
              aria-label={progress}
              className="h-2 w-full"
              value={completed.count}
              max={total.count}
            />
          )}
          <ul className="divide-y text-sm">
            {issues.edges.map(({ node }) => (
              <li
                key={node.id}
                className="flex flex-wrap items-center gap-3 py-3"
              >
                <span className="text-muted-foreground">#{node.number}</span>
                <Link
                  className="min-w-0 flex-1 wrap-break-word hover:underline"
                  to="/workspaces/$workspaceSlug/issues/$issueId"
                  params={{ workspaceSlug: workspace.slug, issueId: node.id }}
                >
                  {node.title}
                </Link>
                {node.estimate != null && (
                  <span>
                    {t("issue:estimate_points", { count: node.estimate })}
                  </span>
                )}
                <span className="text-muted-foreground">
                  {statusName(node.status)}
                </span>
              </li>
            ))}
          </ul>
          <ConnectionNavigation
            cursors={cursors}
            setCursors={setCursors}
            pageInfo={issues.pageInfo}
          />
        </>
      )}
    </section>
  );
}
