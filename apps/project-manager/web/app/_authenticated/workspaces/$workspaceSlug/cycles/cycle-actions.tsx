import { useMutation } from "@apollo/client/react";
import { EllipsisIcon } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FieldSet } from "@/components/thread-ui/field/index.js";
import {
  FormLayout,
  FormLayoutItem,
} from "@/components/thread-ui/form-layout/index.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";

import { Button } from "@/components/thread-ui/button";
import { Input } from "@/components/thread-ui/input";
import { Textarea } from "@/components/thread-ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/thread-ui/dialog/index.js";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/thread-ui/dropdown-menu/index.js";
import { graphql } from "@/gql";
import {
  formValue,
  useFormRequest,
  workspaceRequest,
} from "../components/workspace-form";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import type { CycleUpdateInput, WorkspaceCyclesQuery } from "@/gql/graphql";

const editCycle = graphql(`
  mutation CycleUpdate($id: ID!, $input: CycleUpdateInput!) {
    cycleUpdate(id: $id, input: $input) {
      id
    }
  }
`);
const startCycle = graphql(`
  mutation CycleStartToday($id: ID!) {
    cycleStartToday(id: $id) {
      id
    }
  }
`);
const endCycle = graphql(`
  mutation CycleEndToday($id: ID!) {
    cycleEndToday(id: $id) {
      id
    }
  }
`);

const shiftCycles = graphql(`
  mutation CycleShiftAll($input: CycleShiftAllInput!) {
    cycleShiftAll(input: $input) {
      id
    }
  }
`);
const archiveCycle = graphql(`
  mutation CycleArchive($id: ID!) {
    cycleArchive(id: $id) {
      id
    }
  }
`);

type Period = NonNullable<
  WorkspaceCyclesQuery["currentWorkspace"]
>["cycles"]["edges"][number]["node"];
type Action = "edit" | "start" | "end" | "archive" | "shift";
type Props = {
  today: string;
  cycle: Period;
  previous?: Period;
  onSaved: () => Promise<void>;
};

export function CycleActions({
  cycle,
  onSaved,
  previous,
  startedToday,
  today,
}: Props & { startedToday: boolean }) {
  const { t } = useTranslation("cycle");
  const [action, setAction] = useState<Action>();
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="outline"
              size="sm"
              aria-label={t("action.title")}
            />
          }
        >
          <EllipsisIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem onClick={() => setAction("edit")}>
            {t("common:action.edit")}
          </DropdownMenuItem>
          {cycle.isNext && !startedToday && (
            <DropdownMenuItem onClick={() => setAction("start")}>
              {t("action.start_today")}
            </DropdownMenuItem>
          )}
          {cycle.isActive && cycle.endDate > today && (
            <DropdownMenuItem onClick={() => setAction("end")}>
              {t("action.end_today")}
            </DropdownMenuItem>
          )}
          {cycle.isFuture && (
            <DropdownMenuItem onClick={() => setAction("shift")}>
              {t("action.shift")}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => setAction("archive")}>
            {t("common:action.archive")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {action && (
        <ActionForm
          cycle={cycle}
          today={today}
          previous={previous}
          action={action}
          onSaved={onSaved}
          close={() => setAction(undefined)}
        />
      )}
    </>
  );
}

function ActionForm({
  today,
  previous,
  cycle,
  action,
  onSaved,
  close,
}: Props & { action: Action; close: () => void }) {
  const { t } = useTranslation("cycle");
  const { slug, timezone } = useSelectedWorkspaceContext();
  const options = { context: workspaceRequest(slug) };
  const [shift] = useMutation(shiftCycles, options);
  const [archive] = useMutation(archiveCycle, options);
  const [edit] = useMutation(editCycle, options);
  const [start] = useMutation(startCycle, options);
  const [end] = useMutation(endCycle, options);
  const { pending, failed, submit } = useFormRequest();
  const day = 86400000;
  // A period closed on disable no longer occupies the rest of that day.
  const firstAvailable =
    Date.parse(today) + (previous?.startDate === today ? day : 0);
  const earliest =
    previous && !previous.closedAt
      ? Math.max(firstAvailable, Date.parse(previous.startDate) + 2 * day)
      : firstAvailable;
  const shiftFrom =
    previous && !previous.closedAt
      ? Math.max(firstAvailable, Date.parse(previous.endDate) + day)
      : firstAvailable;
  const [firstDay, setFirstDay] = useState(cycle.startDate);
  const { id, number } = cycle;
  const title = {
    edit: t("action.edit"),
    archive: t("action.archive"),
    shift: t("action.shift"),
    start: t("action.start_today"),
    end: t("action.end_today"),
  }[action];
  const hint = {
    edit: t("action.edit_hint", { number }),
    archive: t("action.archive_hint", { number }),
    shift: t("action.shift_hint", { number }),
    start: t("action.start_hint", { number, timezone }),
    end: t("action.end_hint", { number, timezone }),
  }[action];

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) close();
      }}
    >
      <DialogContent showCloseButton={!pending}>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            void submit(event, async (values) => {
              if (action === "edit") {
                const input: CycleUpdateInput = {};
                const name = formValue(values, "name").trim() || null;
                const description =
                  formValue(values, "description").trim() || null;
                if (name !== cycle.name) input.name = name;
                if (description !== cycle.description)
                  input.description = description;
                if (cycle.isFuture || cycle.isActive) {
                  const lastDay = formValue(values, "endDate");
                  if (firstDay !== cycle.startDate) input.startDate = firstDay;
                  if (lastDay !== cycle.endDate) input.endDate = lastDay;
                }
                if (Object.keys(input).length)
                  await edit({ variables: { id, input } });
              } else if (action === "start") await start({ variables: { id } });
              else if (action === "archive")
                await archive({ variables: { id } });
              else if (action === "shift")
                await shift({
                  variables: {
                    input: {
                      id,
                      daysToShift: Number(formValue(values, "daysToShift")),
                    },
                  },
                });
              else await end({ variables: { id } });
              await refreshAfterMutation(onSaved, { retryInPage: true });
              close();
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{hint}</DialogDescription>
          </DialogHeader>
          <FieldSet disabled={pending}>
            {action === "shift" && (
              <Input
                name="daysToShift"
                label={t("action.days")}
                type="number"
                required
                min={Math.max(
                  -365,
                  (shiftFrom - Date.parse(cycle.startDate)) / day,
                )}
                max={365}
                step={1}
                defaultValue={1}
              />
            )}
            {action === "edit" && (
              <>
                <Input
                  name="name"
                  label={t("action.name")}
                  maxLength={120}
                  defaultValue={cycle.name ?? ""}
                  placeholder={t("number", { number })}
                />
                <Textarea
                  name="description"
                  label={t("common:field.description")}
                  maxLength={5000}
                  rows={4}
                  defaultValue={cycle.description ?? ""}
                />
                {(cycle.isFuture || cycle.isActive) && (
                  <>
                    <FormLayout>
                      {cycle.isFuture && (
                        <FormLayoutItem span="1/2">
                          <Input
                            type="date"
                            name="startDate"
                            label={t("common:field.start_date")}
                            min={new Date(earliest).toISOString().slice(0, 10)}
                            required
                            value={firstDay}
                            onChange={(event) =>
                              setFirstDay(event.target.value)
                            }
                          />
                        </FormLayoutItem>
                      )}
                      <FormLayoutItem span={cycle.isFuture ? "1/2" : "full"}>
                        <Input
                          type="date"
                          name="endDate"
                          label={t("action.end_date")}
                          min={cycle.isActive ? today : firstDay}
                          required
                          defaultValue={cycle.endDate}
                        />
                      </FormLayoutItem>
                    </FormLayout>
                    <p className="text-muted-foreground text-sm">
                      {t("action.dates_hint", { timezone })}
                    </p>
                  </>
                )}
              </>
            )}
          </FieldSet>
          {failed && (
            <p role="alert" className="text-destructive">
              {action === "shift" || (action === "edit" && !cycle.isPast)
                ? t("action.invalid_dates")
                : t("action.failed")}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={close}
            >
              {t("common:action.cancel")}
            </Button>
            <Button type="submit" loading={pending}>
              {action === "edit" ? t("common:action.save") : title}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
