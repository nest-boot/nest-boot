import { useMutation } from "@apollo/client/react";

import { useTranslation } from "react-i18next";
import { PageLayoutSection } from "@/components/thread-ui/page-layout/index.js";
import { SaveBar } from "@/components/form/save-bar.js";
import { getFormChanges } from "@/lib/form-changes.js";
import { Card, CardContent } from "@/components/ui/card.js";
import {
  FormLayout,
  FormLayoutItem,
} from "@/components/thread-ui/form-layout/index.js";

import { Button } from "@/components/thread-ui/button";
import { Input } from "@/components/thread-ui/input";
import { RadioGroup } from "@/components/thread-ui/radio-group";
import { Select } from "@/components/thread-ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/thread-ui/dialog/index.js";
import { graphql } from "@/gql";
import { useSettingsForm } from "../settings/use-settings-form.js";
import { SettingsToggle } from "../settings/settings-toggle.js";
import { workspaceRequest } from "../components/workspace-form";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import type {
  WorkspaceCyclesQuery,
  WorkspaceSettingsUpdateInput,
} from "@/gql/graphql";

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
  WorkspaceCyclesQuery["currentWorkspace"]
>["settings"];
type Props = {
  settings: Settings;
  initial?: boolean;
  writable: boolean;
  onSaved: () => Promise<void>;
};

function initialDraft(settings: Settings) {
  return {
    destination: "keep",
    cyclesEnabled: settings.cyclesEnabled,
    cycleDuration: String(settings.cycleDuration),
    cycleCooldownTime: String(settings.cycleCooldownTime),
    cycleStartDay: settings.cycleStartDay,
    upcomingCycleCount: settings.upcomingCycleCount,
    cycleIssueAutoAssignStarted: settings.cycleIssueAutoAssignStarted,
    cycleIssueAutoAssignCompleted: settings.cycleIssueAutoAssignCompleted,
    cycleLockToActive: settings.cycleLockToActive,
  };
}

export function CycleSettings({
  open,
  onOpenChange,
  ...props
}: Props & { open: boolean; onOpenChange: (open: boolean) => void }) {
  return open ? (
    <CycleSettingsForm {...props} close={() => onOpenChange(false)} />
  ) : null;
}

export function CycleSettingsForm({
  settings,
  initial,
  writable,
  onSaved,
  close,
}: Props & { close?: () => void }) {
  const { t, i18n } = useTranslation("cycle");
  const workspace = useSelectedWorkspaceContext();
  const [save] = useMutation(updateSettings, {
    context: workspaceRequest(workspace.slug),
  });
  const {
    form,
    values: draft,
    pending,
    dirty,
    failed,
    onSubmit,
  } = useSettingsForm({
    defaultValues: {
      ...initialDraft(settings),
      cyclesEnabled: initial || settings.cyclesEnabled,
    },
    writable,
    changes: ({ destination, ...draft }) => {
      if (!draft.cyclesEnabled)
        return settings.cyclesEnabled ? { cyclesEnabled: false } : {};
      const input: WorkspaceSettingsUpdateInput = getFormChanges<
        Partial<Settings>
      >(settings, {
        ...draft,
        cycleDuration: Number(draft.cycleDuration),
        cycleCooldownTime:
          draft.cycleCooldownTime === ""
            ? Number.NaN
            : Number(draft.cycleCooldownTime),
      });
      if (draft.cycleLockToActive) delete input.cycleIssueAutoAssignStarted;
      if (
        (input.cycleLockToActive || input.cyclesEnabled) &&
        draft.cycleLockToActive &&
        destination !== "keep"
      )
        input.moveUnscheduledToBacklog = destination === "backlog";
      return input;
    },
    save: (input) => save({ variables: { input } }),
    refresh: onSaved,
    saved: t("settings.saved"),
    failed: t("settings.save_failed"),
    onSaved: close,
  });
  const {
    cyclesEnabled: enabled,
    cycleLockToActive: locked,
    destination,
  } = draft;
  const enablingLock =
    enabled &&
    locked &&
    !(settings.cyclesEnabled && settings.cycleLockToActive);
  const disabling = settings.cyclesEnabled && !enabled;
  const disabled = !writable || pending;
  const weekday = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    weekday: "long",
    timeZone: "UTC",
  });
  const weekdays = Array.from({ length: 7 }, (_, day) => ({
    value: String(day),
    label: weekday.format(Date.UTC(2023, 0, 1 + day)),
  }));

  const dependentDisabled = disabled || !enabled;
  const schedule = (
    <form id="cycle-settings-form" className="grid gap-2" onSubmit={onSubmit}>
      {!initial && (
        <SettingsToggle
          label={t("settings.scheduling")}
          hint={
            enabled
              ? settings.cyclesEnabled
                ? t("settings.schedule_hint")
                : t("settings.restart_hint")
              : t("settings.off")
          }
          checked={enabled}
          disabled={disabled}
          onChange={(value) => form.setFieldValue("cyclesEnabled", value)}
        />
      )}
      {disabling && (
        <p role="alert" className="text-destructive text-sm">
          {t("settings.disable_hint")}
        </p>
      )}
      <div hidden={!enabled}>
        <FormLayout>
          <FormLayoutItem span="1/2">
            <Select<string>
              label={t("settings.weekday")}
              description={t("settings.weekday_hint")}
              name="cycleStartDay"
              items={weekdays}
              value={String(draft.cycleStartDay)}
              onValueChange={(value) => {
                if (value) form.setFieldValue("cycleStartDay", Number(value));
              }}
              disabled={dependentDisabled}
            />
          </FormLayoutItem>
          <FormLayoutItem span="1/2">
            <Input
              label={t("settings.weeks")}
              description={t("settings.weeks_hint")}
              type="number"
              name="cycleDuration"
              min={1}
              max={8}
              required
              value={draft.cycleDuration}
              onChange={(event) =>
                form.setFieldValue("cycleDuration", event.target.value)
              }
              disabled={dependentDisabled}
            />
          </FormLayoutItem>
          <FormLayoutItem span="1/2">
            <Input
              label={t("settings.cooldown")}
              description={t("settings.cooldown_hint")}
              type="number"
              name="cycleCooldownTime"
              min={0}
              max={3}
              required
              value={draft.cycleCooldownTime}
              onChange={(event) =>
                form.setFieldValue("cycleCooldownTime", event.target.value)
              }
              disabled={dependentDisabled}
            />
          </FormLayoutItem>
          <FormLayoutItem span="1/2">
            <Select<string>
              label={t("settings.ahead")}
              description={t("settings.ahead_hint")}
              name="upcomingCycleCount"
              value={String(draft.upcomingCycleCount)}
              onValueChange={(value) => {
                if (value)
                  form.setFieldValue("upcomingCycleCount", Number(value));
              }}
              items={[1, 2, 3, 4, 6, 8, 10, 12, 15].map((count) => ({
                value: String(count),
                label: String(count),
              }))}
              disabled={dependentDisabled}
            />
          </FormLayoutItem>
        </FormLayout>
      </div>
    </form>
  );
  const rules = (
    <>
      <div className="divide-y">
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
      {failed && (
        <p role="alert" className="text-destructive">
          {t("settings.save_failed")}
        </p>
      )}
    </>
  );
  const saveButton = writable && (
    <Button
      type="submit"
      form="cycle-settings-form"
      disabled={!dirty}
      variant={disabling ? "destructive" : "default"}
      loading={pending}
    >
      {initial
        ? t("settings.enable")
        : disabling
          ? t("settings.disable")
          : t("common:action.save")}
    </Button>
  );
  if (!close)
    return (
      <>
        <PageLayoutSection>
          <Card size="sm">
            <CardContent>{schedule}</CardContent>
          </Card>
        </PageLayoutSection>
        <PageLayoutSection title={t("automation.title")}>
          <Card size="sm">
            <CardContent>{rules}</CardContent>
          </Card>
        </PageLayoutSection>
        <SaveBar
          form="cycle-settings-form"
          dirty={dirty}
          pending={pending}
          destructive={disabling}
          saveLabel={disabling ? t("settings.disable") : undefined}
          onDiscard={() => form.reset()}
        />
      </>
    );
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) close();
      }}
    >
      <DialogContent showCloseButton={!pending} className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("settings.title")}</DialogTitle>
          <DialogDescription>
            {initial
              ? t("settings.first_schedule_hint", {
                  timezone: workspace.timezone,
                })
              : t("settings.hint", { timezone: workspace.timezone })}
          </DialogDescription>
        </DialogHeader>
        {schedule}
        <div className="border-t pt-4">
          <h2 className="text-base font-medium">{t("automation.title")}</h2>
          {rules}
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={close}
          >
            {writable ? t("common:action.cancel") : t("common:action.close")}
          </Button>
          {saveButton}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
