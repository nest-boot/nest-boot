import { Settings2Icon } from "lucide-react";
import { useMutation } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardFooter } from "@/components/ui/card.js";
import { formatCalendarDate } from "@/lib/workspace-date.js";
import { Select } from "@/components/thread-ui/select/index.js";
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
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import { CycleActions } from "./cycle-actions";
import { CycleWork } from "./cycle-work.js";
import { CycleSettings } from "./cycle-settings";
import { useCycles } from "./use-cycles";

const cyclesEnableMutation = graphql(`
  mutation CyclesEnable($input: CyclesEnableInput!) {
    cyclesEnable(input: $input) {
      id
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
  const writable = ability.can("write", "Cycle");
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
        !initial || writable
          ? {
              label: initial ? t("settings.customize") : t("settings.title"),
              icon: <Settings2Icon />,
              onAction: () => setSettingsOpen(true),
            }
          : undefined
      }
    >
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
      <PageLayout className="grid-cols-[min(32%,20rem)_minmax(0,1fr)]">
        {(initial || !selected || !settings.cyclesEnabled || !activeCycle) && (
          <PageLayoutSection>
            {initial ? (
              !writable ? (
                <p>{t("settings.disabled")}</p>
              ) : (
                <div className="max-w-lg">
                  <Card>
                    <CardContent>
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
                          {t("settings.setup", {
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
                              label={t("settings.first_day")}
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
                              label={t("settings.weeks")}
                              min={1}
                              max={8}
                              step={1}
                              defaultValue={settings.cycleDuration}
                            />
                          </FormLayoutItem>
                        </FormLayout>
                        {failed && (
                          <p role="alert">{t("settings.enable_failed")}</p>
                        )}
                      </form>
                    </CardContent>
                    <CardFooter>
                      <Button
                        form="cycle-setup"
                        type="submit"
                        loading={pending}
                      >
                        {t("settings.enable")}
                      </Button>
                    </CardFooter>
                  </Card>
                </div>
              )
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
              <Card size="sm">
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
              <Card size="sm">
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
