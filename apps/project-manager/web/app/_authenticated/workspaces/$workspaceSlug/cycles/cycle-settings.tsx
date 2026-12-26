import { useMutation } from "@apollo/client/react";

import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  FormLayout,
  FormLayoutItem,
} from "@/components/thread-ui/form-layout/index.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";

import { Button } from "@/components/thread-ui/button";
import { Input } from "@/components/thread-ui/input";
import { RadioGroup } from "@/components/thread-ui/radio-group";
import { Select } from "@/components/thread-ui/select";
import { toast } from "@/components/thread-ui/toast";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/thread-ui/dialog/index.js";
import { FieldLabel } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { graphql } from "@/gql";
import {
  formValue,
  useFormRequest,
  workspaceRequest,
} from "../components/workspace-form";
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

export function CycleSettings({
  open,
  onOpenChange,
  ...props
}: Props & { open: boolean; onOpenChange: (open: boolean) => void }) {
  return open ? (
    <SettingsForm {...props} close={() => onOpenChange(false)} />
  ) : null;
}

function Toggle({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  disabled: boolean;
  onChange: (value: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="space-y-1">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <p
          id={id + "-hint"}
          className="text-muted-foreground text-xs leading-relaxed"
        >
          {hint}
        </p>
      </div>
      <Switch
        id={id}
        aria-label={label}
        aria-describedby={id + "-hint"}
        disabled={disabled}
        checked={checked}
        onCheckedChange={onChange}
      />
    </div>
  );
}

function SettingsForm({
  settings,
  initial,
  writable,
  onSaved,
  close,
}: Props & { close: () => void }) {
  const { t, i18n } = useTranslation("cycle");
  const workspace = useSelectedWorkspaceContext();
  const [save] = useMutation(updateSettings, {
    context: workspaceRequest(workspace.slug),
  });
  const { submit, pending, failed } = useFormRequest();
  const [enabled, setEnabled] = useState(initial || settings.cyclesEnabled);
  const [started, setStarted] = useState(settings.cycleIssueAutoAssignStarted);
  const [completed, setCompleted] = useState(
    settings.cycleIssueAutoAssignCompleted,
  );
  const [locked, setLocked] = useState(settings.cycleLockToActive);
  const [destination, setDestination] = useState("keep");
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

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) close();
      }}
    >
      <DialogContent showCloseButton={!pending} className="sm:max-w-xl">
        <form
          className="space-y-4"
          onSubmit={(event) => {
            if (disabled) {
              event.preventDefault();
              return;
            }
            void submit(event, async (values) => {
              const draft = {
                cyclesEnabled: enabled,
                cycleDuration: Number(formValue(values, "cycleDuration")),
                cycleCooldownTime: Number(
                  formValue(values, "cycleCooldownTime"),
                ),
                upcomingCycleCount: Number(
                  formValue(values, "upcomingCycleCount"),
                ),
                cycleStartDay: Number(formValue(values, "cycleStartDay")),
                cycleIssueAutoAssignStarted: started,
                cycleIssueAutoAssignCompleted: completed,
                cycleLockToActive: locked,
              };
              const changes: WorkspaceSettingsUpdateInput = Object.fromEntries(
                Object.entries(draft).filter(
                  ([field, value]) =>
                    value !== settings[field as keyof typeof draft],
                ),
              );
              if (locked) delete changes.cycleIssueAutoAssignStarted;
              if (enablingLock && destination !== "keep")
                changes.moveUnscheduledToBacklog = destination === "backlog";
              if (Object.keys(changes).length) {
                await save({ variables: { input: changes } });
                toast.add({ type: "success", title: t("settings.saved") });
                await refreshAfterMutation(onSaved, { retryInPage: true });
              }
              close();
            });
          }}
        >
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
          {!initial && (
            <Toggle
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
              onChange={setEnabled}
            />
          )}
          <FormLayout>
            <FormLayoutItem span="1/2">
              <Select<string>
                label={t("settings.weekday")}
                name="cycleStartDay"
                items={weekdays}
                defaultValue={String(settings.cycleStartDay)}
                disabled={disabled}
              />
            </FormLayoutItem>
            <FormLayoutItem span="1/2">
              <Input
                label={t("settings.weeks")}
                type="number"
                name="cycleDuration"
                min={1}
                max={8}
                required
                defaultValue={settings.cycleDuration}
                disabled={disabled}
              />
            </FormLayoutItem>
            <FormLayoutItem span="1/2">
              <Input
                label={t("settings.cooldown")}
                type="number"
                name="cycleCooldownTime"
                min={0}
                max={3}
                required
                defaultValue={settings.cycleCooldownTime}
                disabled={disabled}
              />
            </FormLayoutItem>
            <FormLayoutItem span="1/2">
              <Select<string>
                label={t("settings.ahead")}
                name="upcomingCycleCount"
                defaultValue={String(settings.upcomingCycleCount)}
                items={[1, 2, 3, 4, 6, 8, 10, 12, 15].map((count) => ({
                  value: String(count),
                  label: String(count),
                }))}
                disabled={disabled}
              />
            </FormLayoutItem>
          </FormLayout>
          <div className="border-t pt-4">
            <h3 className="font-semibold">{t("automation.title")}</h3>
            <div className="divide-y">
              <Toggle
                label={t("automation.started")}
                hint={t("automation.started_hint")}
                checked={started && !locked}
                disabled={disabled || locked}
                onChange={setStarted}
              />
              <Toggle
                label={t("automation.completed")}
                hint={t("automation.completed_hint")}
                checked={completed}
                disabled={disabled}
                onChange={setCompleted}
              />
              <Toggle
                label={t("automation.lock")}
                hint={t("automation.lock_hint")}
                checked={locked}
                disabled={disabled}
                onChange={(checked) => {
                  setLocked(checked);
                  if (checked) setStarted(false);
                }}
              />
            </div>
            {enablingLock && (
              <RadioGroup
                label={t("automation.existing")}
                value={destination}
                disabled={disabled}
                onValueChange={setDestination}
                items={[
                  { value: "keep", label: t("automation.leave_existing") },
                  { value: "schedule", label: t("automation.assign_existing") },
                  { value: "backlog", label: t("automation.move_backlog") },
                ]}
              />
            )}
          </div>
          {failed && (
            <p role="alert" className="text-destructive">
              {t("settings.save_failed")}
            </p>
          )}
          {disabling && (
            <p role="alert" className="text-destructive text-sm">
              {t("settings.disable_hint")}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={close}
            >
              {writable ? t("common:action.cancel") : t("common:action.close")}
            </Button>
            {writable && (
              <Button
                type="submit"
                variant={disabling ? "destructive" : "default"}
                loading={pending}
              >
                {initial
                  ? t("settings.enable")
                  : disabling
                    ? t("settings.disable")
                    : t("common:action.save")}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
