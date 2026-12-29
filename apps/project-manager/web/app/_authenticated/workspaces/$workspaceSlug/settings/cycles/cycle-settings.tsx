import { useMutation } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { PageLayoutSection } from "@/components/thread-ui/page-layout/index.js";
import { SaveBar } from "@/components/form/save-bar.js";
import { getFormChanges } from "@/lib/form-changes.js";
import { Card, CardContent } from "@/components/thread-ui/card/index.js";
import { FieldLabel } from "@/components/thread-ui/field/index.js";
import { formatCalendarDate } from "@/lib/workspace-date.js";
import { Input } from "@/components/thread-ui/input/index.js";
import { RadioGroup } from "@/components/thread-ui/radio-group/index.js";
import { Select } from "@/components/thread-ui/select/index.js";
import { graphql } from "@/gql/index.js";
import { useSettingsForm } from "../use-settings-form.js";
import { SettingsToggle } from "../settings-toggle.js";
import { workspaceRequest } from "../../components/workspace-form.js";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context.js";
import { useWorkspaceToday } from "../../hooks/use-workspace-today.js";
import type { ReactNode } from "react";
import type {
  WorkspaceCycleSettingsQuery,
  WorkspaceSettingsUpdateInput,
} from "@/gql/graphql.js";

const updateSettings = graphql(`
  mutation CycleSettingsUpdate($input: WorkspaceSettingsUpdateInput!) {
    workspaceSettingsUpdate(input: $input) {
      settings {
        cyclesEnabled
      }
    }
  }
`);

type Settings = NonNullable<
  WorkspaceCycleSettingsQuery["currentWorkspace"]
>["settings"];
type Props = {
  settings: Settings;
  nextStart?: string;
  writable: boolean;
  onSaved: () => Promise<void>;
};

function initialDraft(settings: Settings) {
  return {
    destination: "keep",
    firstCycleStartDate: undefined as string | undefined,
    cyclesEnabled: settings.cyclesEnabled,
    cycleDuration: settings.cycleDuration,
    cycleCooldownTime: settings.cycleCooldownTime,
    cycleStartDay: settings.cycleStartDay,
    upcomingCycleCount: settings.upcomingCycleCount,
    cycleIssueAutoAssignStarted: settings.cycleIssueAutoAssignStarted,
    cycleIssueAutoAssignCompleted: settings.cycleIssueAutoAssignCompleted,
    cycleLockToActive: settings.cycleLockToActive,
  };
}

function ScheduleRow({
  name,
  label,
  hint,
  children,
}: {
  name: string;
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-4 first:pt-0 last:pb-0">
      <div className="min-w-0 space-y-0.5">
        <FieldLabel htmlFor={name}>{label}</FieldLabel>
        {hint && (
          <p id={name + "-hint"} className="text-muted-foreground text-xs">
            {hint}
          </p>
        )}
      </div>
      <div className="w-36 shrink-0 sm:w-52">{children}</div>
    </div>
  );
}

function addDays(date: string, days: number) {
  return new Date(Date.parse(date) + days * 86400000)
    .toISOString()
    .slice(0, 10);
}

export function CycleSettingsForm({
  settings,
  nextStart,
  writable,
  onSaved,
}: Props) {
  const today = useWorkspaceToday();
  const { t, i18n } = useTranslation("cycle");
  const workspace = useSelectedWorkspaceContext();
  const [save] = useMutation(updateSettings, {
    context: workspaceRequest(workspace.slug),
  });
  const form = useSettingsForm({
    defaultValues: initialDraft(settings),
    writable,
    changes: ({ destination, firstCycleStartDate, ...draft }) => {
      if (!draft.cyclesEnabled)
        return settings.cyclesEnabled ? { cyclesEnabled: false } : {};
      const input: WorkspaceSettingsUpdateInput = getFormChanges(
        settings,
        draft,
      );
      if (!settings.cyclesEnabled && firstCycleStartDate !== undefined) {
        delete input.cycleStartDay;
        input.firstCycleStartDate = firstCycleStartDate;
      }
      if (draft.cycleLockToActive) delete input.cycleIssueAutoAssignStarted;
      if (
        (input.cycleLockToActive || input.cyclesEnabled) &&
        draft.cycleLockToActive &&
        destination !== "keep"
      )
        input.moveUnscheduledToBacklog = destination === "backlog";
      return input;
    },
    saveAction: ({ cyclesEnabled }) => {
      const disabling = settings.cyclesEnabled && !cyclesEnabled;
      return {
        destructive: disabling,
        saveLabel: disabling ? t("settings.disable") : undefined,
      };
    },
    save: (input) => save({ variables: { input } }),
    refresh: onSaved,
    saved: t("settings.saved"),
    failed: t("settings.save_failed"),
  });
  const { values: draft, pending, failed } = form;
  const {
    cyclesEnabled: enabled,
    cycleLockToActive: locked,
    destination,
  } = draft;
  const enablingLock =
    enabled &&
    locked &&
    !(settings.cyclesEnabled && settings.cycleLockToActive);
  const disabling = form.saveAction?.destructive;
  const disabled = !writable || pending;
  const weekday = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    weekday: "long",
    timeZone: "UTC",
  });
  const weekdays = Array.from({ length: 7 }, (_, day) => ({
    value: String(day),
    label: weekday.format(Date.UTC(2023, 0, 1 + day)),
  }));

  const specificDate = draft.firstCycleStartDate !== undefined;
  if (!settings.cyclesEnabled)
    weekdays.unshift({ value: "date", label: t("settings.specific_date") });
  const dependentDisabled = disabled || !enabled;
  const firstDay =
    draft.firstCycleStartDate ??
    addDays(
      today,
      (draft.cycleStartDay - new Date(today).getUTCDay() + 7) % 7 || 7,
    );
  const nextDay = settings.cyclesEnabled ? nextStart : firstDay;
  const weekOptions = Array.from({ length: 8 }, (_, i) => ({
    value: String(i + 1),
    label: t("settings.week_count", { count: i + 1 }),
  }));
  const schedule = enabled && (
    <Card>
      <CardContent>
        <div className="divide-y">
          <ScheduleRow label={t("settings.weeks")} name="cycleDuration">
            <Select<string>
              id="cycleDuration"
              name="cycleDuration"
              items={weekOptions}
              value={String(draft.cycleDuration)}
              onValueChange={(value) => {
                if (value) form.setFieldValue("cycleDuration", Number(value));
              }}
              disabled={disabled}
            />
          </ScheduleRow>
          <ScheduleRow label={t("settings.cooldown")} name="cycleCooldownTime">
            <Select<string>
              id="cycleCooldownTime"
              name="cycleCooldownTime"
              items={[
                { value: "0", label: t("settings.no_cooldown") },
                ...weekOptions.slice(0, 3),
              ]}
              value={String(draft.cycleCooldownTime)}
              onValueChange={(value) => {
                if (value)
                  form.setFieldValue("cycleCooldownTime", Number(value));
              }}
              disabled={disabled}
            />
          </ScheduleRow>
          <ScheduleRow
            name="cycleStartDay"
            label={t("settings.weekday")}
            hint={
              nextDay
                ? t("settings.next_start", {
                    date: formatCalendarDate(nextDay, i18n.resolvedLanguage),
                  })
                : undefined
            }
          >
            <Select<string>
              id="cycleStartDay"
              aria-describedby={nextDay ? "cycleStartDay-hint" : undefined}
              name="cycleStartDay"
              items={weekdays}
              value={specificDate ? "date" : String(draft.cycleStartDay)}
              onValueChange={(value) => {
                if (!value) return;
                form.setFieldValue(
                  "firstCycleStartDate",
                  value === "date" ? today : undefined,
                );
                if (value !== "date")
                  form.setFieldValue("cycleStartDay", Number(value));
              }}
              disabled={disabled}
            />
          </ScheduleRow>
          {specificDate && (
            <ScheduleRow
              name="firstCycleStartDate"
              label={t("settings.first_day")}
              hint={t("settings.date_hint", { timezone: workspace.timezone })}
            >
              <Input
                type="date"
                id="firstCycleStartDate"
                name="firstCycleStartDate"
                aria-describedby="firstCycleStartDate-hint"
                min={today}
                max={addDays(today, 365)}
                value={draft.firstCycleStartDate}
                onChange={(event) =>
                  form.setFieldValue("firstCycleStartDate", event.target.value)
                }
                required
                disabled={disabled}
              />
            </ScheduleRow>
          )}
          <ScheduleRow name="upcomingCycleCount" label={t("settings.ahead")}>
            <Select<string>
              id="upcomingCycleCount"
              name="upcomingCycleCount"
              value={String(draft.upcomingCycleCount)}
              onValueChange={(value) => {
                if (value)
                  form.setFieldValue("upcomingCycleCount", Number(value));
              }}
              items={[1, 2, 3, 4, 6, 8, 10, 12, 15].map((count) => ({
                value: String(count),
                label: t("settings.cycle_count", { count }),
              }))}
              disabled={disabled}
            />
          </ScheduleRow>
        </div>
      </CardContent>
    </Card>
  );
  const rules = (
    <>
      <div className="divide-y">
        <SettingsToggle
          label={t("automation.lock")}
          hint={t("automation.lock_hint")}
          checked={locked}
          disabled={dependentDisabled}
          onChange={(checked) => {
            form.setFieldValue("cycleLockToActive", checked);
            form.setFieldValue("destination", "keep");
          }}
        />
        <SettingsToggle
          label={t("automation.started")}
          hint={t("automation.started_hint")}
          checked={draft.cycleIssueAutoAssignStarted && !locked}
          disabled={dependentDisabled || locked}
          onChange={(value) =>
            form.setFieldValue("cycleIssueAutoAssignStarted", value)
          }
        />
        <SettingsToggle
          label={t("automation.completed")}
          hint={t("automation.completed_hint")}
          checked={draft.cycleIssueAutoAssignCompleted}
          disabled={dependentDisabled}
          onChange={(value) =>
            form.setFieldValue("cycleIssueAutoAssignCompleted", value)
          }
        />
      </div>
      {enablingLock && (
        <RadioGroup
          label={t("automation.existing")}
          value={destination}
          disabled={dependentDisabled}
          onValueChange={(value) => form.setFieldValue("destination", value)}
          items={[
            { value: "keep", label: t("automation.leave_existing") },
            { value: "schedule", label: t("automation.assign_existing") },
            { value: "backlog", label: t("automation.move_backlog") },
          ]}
        />
      )}
    </>
  );
  return (
    <>
      <form id={form.formId} className="contents" onSubmit={form.onSubmit}>
        <PageLayoutSection>
          <Card>
            <CardContent>
              <SettingsToggle
                label={t("settings.enable")}
                checked={enabled}
                disabled={disabled}
                onChange={(value) => form.setFieldValue("cyclesEnabled", value)}
              />
              {disabling && (
                <p role="alert" className="text-destructive text-sm">
                  {t("settings.disable_hint")}
                </p>
              )}
            </CardContent>
          </Card>
          {schedule}
        </PageLayoutSection>
        <PageLayoutSection
          title={t("automation.title")}
          description={t("automation.description")}
        >
          <Card>
            <CardContent>{rules}</CardContent>
          </Card>
        </PageLayoutSection>
        {failed && (
          <p role="alert" className="text-destructive col-span-full text-sm">
            {t("settings.save_failed")}
          </p>
        )}
      </form>
      <SaveBar form={form} />
    </>
  );
}
