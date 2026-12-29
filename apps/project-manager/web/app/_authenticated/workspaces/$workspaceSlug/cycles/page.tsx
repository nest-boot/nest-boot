import { Settings2Icon } from "lucide-react";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent } from "@/components/thread-ui/card/index.js";
import { Empty } from "@/components/thread-ui/empty/index.js";
import { formatCalendarDate } from "@/lib/workspace-date.js";
import { Select } from "@/components/thread-ui/select/index.js";
import { QueryReadError } from "@/components/query-feedback.js";
import { Link } from "@/components/link.js";
import { Button } from "@/components/thread-ui/button/index.js";
import { Page } from "@/components/thread-ui/page/index.js";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout/index.js";
import { useAbility } from "@/contexts/ability-context.js";
import { ConnectionNavigation } from "../components/connection-navigation.js";
import { WorkspaceDate } from "../components/workspace-date.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context.js";
import { CycleActions } from "./cycle-actions.js";
import { CycleWork } from "./cycle-work.js";
import { useCycles } from "./use-cycles.js";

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
      <Page variant="full" title={t("title")}>
        <p>{t("read_denied")}</p>
      </Page>
    );
  return <CycleSchedule key={workspace.id} />;
}

function CycleSchedule() {
  const { t, i18n } = useTranslation("cycle");
  const ability = useAbility();
  const workspace = useSelectedWorkspaceContext();
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [selectedId, setSelectedId] = useState<string>();
  const { data, today, error, refetch } = useCycles(cursors.at(-1));
  const schedule = data?.currentWorkspace;
  if (error || !schedule || schedule.id !== workspace.id)
    return (
      <Page variant="full" title={t("title")}>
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
  const settingsLink = (
    <Link
      to="/workspaces/$workspaceSlug/settings/cycles"
      params={{ workspaceSlug: workspace.slug }}
    />
  );
  const selected =
    cycles.find((cycle) => cycle.id === selectedId) ??
    cycles.find((cycle) => cycle.id === activeCycle?.id) ??
    cycles.find((cycle) => cycle.isNext) ??
    cycles.at(-1);
  return (
    <Page
      variant="full"
      title={t("title")}
      primaryAction={
        initial
          ? undefined
          : {
              label: t("settings.title"),
              icon: <Settings2Icon />,
              render: settingsLink,
            }
      }
    >
      <PageLayout className="grid-cols-[min(32%,20rem)_minmax(0,1fr)]">
        {(!selected || !settings.cyclesEnabled || !activeCycle) && (
          <PageLayoutSection>
            {initial ? (
              <Card>
                <CardContent>
                  <Empty
                    title={t("settings.off")}
                    description={
                      ability.can("write", "Cycle")
                        ? t("settings.description")
                        : t("settings.disabled")
                    }
                    primaryAction={{
                      label: t("settings.title"),
                      render: settingsLink,
                    }}
                  />
                </CardContent>
              </Card>
            ) : !selected ? (
              <p>{t("empty_schedule")}</p>
            ) : (
              <p>{settings.cyclesEnabled ? t("between") : t("settings.off")}</p>
            )}
          </PageLayoutSection>
        )}
        {selected && (
          <>
            <PageLayoutSection className="@3xl/page-layout:col-span-1">
              <Card>
                <CardContent>
                  <div className="flex flex-col gap-3">
                    <div className="@3xl/page-layout:hidden">
                      <Select
                        aria-label={t("field")}
                        value={selected.id}
                        onValueChange={(value) => {
                          if (value) setSelectedId(value);
                        }}
                        items={cycles.map((cycle) => ({
                          value: cycle.id,
                          label: [
                            t("number", { number: cycle.number }),
                            cycle.name,
                            cycle.isActive
                              ? t("current")
                              : formatCalendarDate(
                                  cycle.startDate,
                                  i18n.resolvedLanguage,
                                ),
                          ]
                            .filter(Boolean)
                            .join(" · "),
                        }))}
                      />
                    </div>
                    <nav
                      aria-label={t("title")}
                      className="hidden space-y-1 @3xl/page-layout:block"
                    >
                      {cycles.map((cycle) => (
                        <Button
                          variant={
                            selected.id === cycle.id ? "secondary" : "ghost"
                          }
                          type="button"
                          key={cycle.id}
                          className="grid h-auto w-full grid-cols-1 justify-stretch text-left"
                          aria-pressed={selected.id === cycle.id}
                          onClick={() => setSelectedId(cycle.id)}
                        >
                          <span className="grid w-full min-w-0 gap-1 py-2">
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
                            <span className="text-muted-foreground text-left text-xs whitespace-normal">
                              <WorkspaceDate value={cycle.startDate} /> –{" "}
                              <WorkspaceDate value={cycle.endDate} />
                            </span>
                          </span>
                        </Button>
                      ))}
                    </nav>
                    <ConnectionNavigation
                      cursors={cursors}
                      setCursors={setCursors}
                      pageInfo={schedule.cycles.pageInfo}
                    />
                  </div>
                </CardContent>
              </Card>
            </PageLayoutSection>
            <PageLayoutSection className="@3xl/page-layout:col-span-1">
              <Card>
                <CardContent>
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
                </CardContent>
              </Card>
            </PageLayoutSection>
          </>
        )}
      </PageLayout>
    </Page>
  );
}
