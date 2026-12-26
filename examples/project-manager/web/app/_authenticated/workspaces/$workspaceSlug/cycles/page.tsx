import { Settings2Icon } from "lucide-react";
import { useMutation, useQuery } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  FormLayout,
  FormLayoutItem,
} from "@/components/thread-ui/form-layout/index.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";
import { QueryReadError } from "@/components/query-feedback.js";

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
import { WorkspaceDate } from "../components/workspace-date";
import {
  formValue,
  useFormRequest,
  workspaceRequest,
} from "../components/workspace-form";
import { useEstimation } from "../issues/components/use-estimation";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import { useIssueStatusName } from "../issues/components/use-issue-status-name";
import { CycleActions } from "./cycle-actions";
import { CycleProgress } from "./cycle-progress";
import { CycleSettings } from "./cycle-settings";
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
    $id: ID!
    $history: Boolean!
    $unfinished: Boolean!
    $filter: IssueFilter!
    $completed: IssueFilter!
    $after: String
  ) {
    cycle(id: $id) {
      id
      startDate
      endDate
      closedAt
      progress
      defaultIssueEstimate
      scope
      completedScope
      inProgressScope
      isActive
      isFuture
      capacityBasedOnMembers @include(if: $history)
      capacity @include(if: $history)
      scopeHistory @include(if: $history)
      completedScopeHistory @include(if: $history)
      inProgressScopeHistory @include(if: $history)
      uncompletedIssuesUponClose(first: 30, after: $after)
        @include(if: $unfinished) {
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
    }
    issues(first: 30, filter: $filter, after: $after) @skip(if: $unfinished) {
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
  if (!ability.can("read", "Cycle"))
    return (
      <Page title={t("title")}>
        <p>{t("read_denied")}</p>
      </Page>
    );
  return <CycleSchedule key={workspace.id} />;
}

function CycleSchedule() {
  const { t } = useTranslation("cycle");
  const ability = useAbility();
  const workspace = useSelectedWorkspaceContext();
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string>();
  const { data, today, error, refetch } = useCycles(cursors.at(-1));
  const [cyclesEnable] = useMutation(cyclesEnableMutation, {
    context: workspaceRequest(workspace.slug),
  });
  const { submit, pending, failed } = useFormRequest();

  const schedule = data?.currentWorkspace;
  if (error || !schedule || schedule.id !== workspace.id)
    return (
      <Page title={t("title")}>
        {error || data ? (
          <QueryReadError retry={refetch} />
        ) : (
          <p role="status">{t("loading")}</p>
        )}
      </Page>
    );
  const { settings, activeCycle } = schedule;
  const cycles = schedule.cycles.edges.map(({ node }) => node).reverse();
  const initial = !cycles.length && !settings.cyclesEnabled;
  const writable = ability.can("write", "Cycle");
  const selected =
    cycles.find((cycle) => cycle.id === selectedId) ??
    cycles.find((cycle) => cycle.id === activeCycle?.id) ??
    cycles.find((cycle) => cycle.isNext) ??
    cycles.at(-1);
  return (
    <Page
      title={t("title")}
      primaryAction={
        !initial || writable
          ? {
              label: t(initial ? "customize" : "settings"),
              icon: <Settings2Icon />,
              onAction: () => setSettingsOpen(true),
            }
          : undefined
      }
    >
      <PageLayout>
        <PageLayoutSection>
          <CycleSettings
            open={settingsOpen}
            onOpenChange={setSettingsOpen}
            settings={settings}
            initial={initial}
            writable={writable}
            onSaved={async () => {
              setSelectedId(undefined);
              if (cursors.length > 1) setCursors([null]);
              else await refetch();
            }}
          />
          {initial ? (
            !writable ? (
              <p>{t("disabled")}</p>
            ) : (
              <div className="max-w-lg space-y-4 rounded-lg border p-5">
                <form
                  id="cycle-setup"
                  className="space-y-4"
                  onSubmit={(event) => {
                    void submit(event, async (values) => {
                      await cyclesEnable({
                        variables: {
                          input: {
                            startDate: formValue(values, "startDate"),
                            durationWeeks: Number(
                              formValue(values, "durationWeeks"),
                            ),
                          },
                        },
                      });
                      await refreshAfterMutation(refetch, {
                        retryInPage: true,
                      });
                    });
                  }}
                >
                  <p className="text-sm">
                    {t("setup", {
                      timezone: workspace.timezone,
                      ahead: settings.upcomingCycleCount,
                    })}
                  </p>
                  <FormLayout>
                    <FormLayoutItem span="1/2">
                      <Input
                        required
                        type="date"
                        name="startDate"
                        disabled={pending}
                        label={t("first_day")}
                        min={today}
                        defaultValue={today}
                      />
                    </FormLayoutItem>
                    <FormLayoutItem span="1/2">
                      <Input
                        required
                        type="number"
                        name="durationWeeks"
                        disabled={pending}
                        label={t("weeks")}
                        min={1}
                        max={8}
                        step={1}
                        defaultValue={settings.cycleDuration}
                      />
                    </FormLayoutItem>
                  </FormLayout>
                  {failed && <p role="alert">{t("enable_failed")}</p>}
                </form>
                <Button form="cycle-setup" type="submit" loading={pending}>
                  {t("enable")}
                </Button>
              </div>
            )
          ) : !selected ? (
            <p>{t("empty_schedule")}</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <span
                    aria-hidden
                    className={
                      activeCycle
                        ? "bg-primary size-2 rounded-full"
                        : "bg-muted-foreground size-2 rounded-full"
                    }
                  />
                  {!settings.cyclesEnabled
                    ? t("off")
                    : activeCycle
                      ? t("active", { number: activeCycle.number })
                      : t("between")}
                </div>
              </div>
              <div className="grid items-start gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
                <div className="space-y-2">
                  {cycles.map((cycle) => (
                    <Button
                      variant={
                        selected.id === cycle.id ? "secondary" : "outline"
                      }
                      type="button"
                      key={cycle.id}
                      className="grid h-auto w-full grid-cols-1 justify-stretch"
                      aria-pressed={selected.id === cycle.id}
                      onClick={() => setSelectedId(cycle.id)}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-medium">
                          {t("number", { number: cycle.number })}
                        </span>
                        <span className="text-muted-foreground text-xs">
                          {cycle.isPast
                            ? t("past")
                            : cycle.isFuture
                              ? t("upcoming")
                              : t("current")}
                        </span>
                      </span>
                      {cycle.name && (
                        <span className="block truncate text-left text-sm">
                          {cycle.name}
                        </span>
                      )}
                      <span className="text-muted-foreground text-xs">
                        <WorkspaceDate value={cycle.startDate} /> –{" "}
                        <WorkspaceDate value={cycle.endDate} />
                      </span>
                    </Button>
                  ))}
                  <ConnectionNavigation
                    cursors={cursors}
                    setCursors={setCursors}
                    pageInfo={schedule.cycles.pageInfo}
                  />
                </div>
                <section className="grid min-w-0 gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="min-w-0 font-medium wrap-anywhere">
                      {selected.name ||
                        t("number", { number: selected.number })}
                    </h2>
                    <div className="flex items-center gap-3">
                      {ability.can("read", "Issue") &&
                        ability.can("read", "IssueStatus") && (
                          <Link
                            className="text-sm underline"
                            to="/workspaces/$workspaceSlug/issues"
                            params={{ workspaceSlug: workspace.slug }}
                          >
                            {t("manage")}
                          </Link>
                        )}
                      {ability.can("write", "Cycle") && (
                        <CycleActions
                          key={selected.id}
                          cycle={selected}
                          today={today}
                          previous={cycles[cycles.indexOf(selected) - 1]}
                          startedToday={cycles.some(
                            (cycle) => cycle.startDate === today,
                          )}
                          onSaved={async () => {
                            const result = await refetch();
                            if (
                              cursors.length > 1 &&
                              result.data?.currentWorkspace?.cycles.edges
                                .length === 0
                            ) {
                              setCursors(cursors.slice(0, -1));
                            }
                          }}
                        />
                      )}
                    </div>
                  </div>
                  {selected.description && (
                    <p className="text-muted-foreground text-sm wrap-anywhere whitespace-pre-wrap">
                      {selected.description}
                    </p>
                  )}
                  {ability.can("read", "Issue") &&
                    ability.can("read", "IssueStatus") && (
                      <CycleWork
                        key={[
                          selected.id,
                          today,
                          selected.startDate,
                          selected.endDate,
                          selected.closedAt,
                        ].join()}
                        id={selected.id}
                      />
                    )}
                </section>
              </div>
            </>
          )}
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}

function CycleWork({ id }: { id: string }) {
  const { t } = useTranslation("cycle");
  const workspace = useSelectedWorkspaceContext();
  const statusName = useIssueStatusName();
  const estimation = useEstimation();
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const history = useAbility().can("read", "IssueHistory");
  const [unfinished, setUnfinished] = useState(false);
  const filter = { cycle_id: { $eq: id } };
  const { data, error, loading } = useQuery(cycleIssues, {
    context: workspaceRequest(workspace.slug),
    variables: {
      id,
      history,
      unfinished,
      filter,
      completed: { ...filter, completed_at: { $ne: null } },
      after: cursors.at(-1),
    },
    fetchPolicy: "no-cache",
  });
  if (error) return <p role="alert">{t("load_failed")}</p>;
  if (loading || !data) return <p role="status">{t("loading")}</p>;
  const { completed, total, cycle } = data;
  const issues = unfinished ? cycle?.uncompletedIssuesUponClose : data.issues;
  if (!cycle || !issues) return <p role="alert">{t("load_failed")}</p>;
  const progress = t("progress", {
    done:
      completed.precision === "AT_LEAST"
        ? `${completed.count}+`
        : completed.count,
    total: total.precision === "AT_LEAST" ? `${total.count}+` : total.count,
  });
  return (
    <>
      <CycleProgress cycle={cycle} />
      {history && cycle.closedAt && (
        <div className="flex flex-wrap gap-2">
          {[false, true].map((value) => (
            <Button
              key={String(value)}
              size="sm"
              variant={unfinished === value ? "secondary" : "outline"}
              aria-pressed={unfinished === value}
              onClick={() => {
                setUnfinished(value);
                setCursors([null]);
              }}
            >
              {value ? t("unfinished") : t("assigned")}
            </Button>
          ))}
        </div>
      )}
      {!issues.edges.length ? (
        <p className="text-muted-foreground text-sm">
          {unfinished ? t("none_unfinished") : t("empty")}
        </p>
      ) : (
        <>
          {!unfinished && (
            <p className="text-muted-foreground text-sm">{progress}</p>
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
                {estimation.enabled && node.estimate != null && (
                  <span>{estimation.label(node.estimate)}</span>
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
    </>
  );
}
