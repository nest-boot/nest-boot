import { Repeat2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { PropertySelect } from "@/components/thread-ui/property-list/index.js";
import { assignedCycle } from "../../../../../../src/app/issue-status/utils/assigned-cycle.util.js";
import { useCycleOptions } from "./use-cycle-options.js";
import type { PropertySelectProps } from "@/components/thread-ui/property-list/index.js";
import type { IssueStatusType } from "@/gql/graphql";

export function CycleSelect({
  variant,
  current,
  status,
  previousStatus,
  value,
  onChange,
  disabled,
}: {
  status?: IssueStatusType;
  previousStatus?: IssueStatusType;
  variant?: PropertySelectProps["variant"];
  current?: { id: string; number: number } | null;
  value?: string | null;
  onChange: (id: string | null) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation("cycle");
  const { schedule, periods, option, loading, controls } = useCycleOptions();
  if (!schedule || !periods.length) return controls;
  const { settings } = schedule;
  const choice = value === undefined ? current?.id : value;
  const planned =
    periods.find((cycle) => cycle.id === choice) ??
    (current && current.id === choice
      ? { ...current, isPast: true, isFuture: false }
      : null);
  const calendar = {
    current: schedule.activeCycle?.id,
    next: periods.find((cycle) => cycle.isNext)?.id,
  };
  function predict(selected: typeof planned) {
    if (status === "BACKLOG" && status !== previousStatus) return null;
    if (!settings.cyclesEnabled || !status || previousStatus === status)
      return selected?.id ?? null;
    return assignedCycle({ status, settings, selected, ...calendar });
  }
  const predicted = predict(planned);
  const emptyTarget = predict(null);
  const target = periods.find((cycle) => cycle.id === emptyTarget);
  const options = periods
    .filter((cycle) => {
      return (
        (!cycle.isPast ||
          previousStatus === status ||
          status === "COMPLETED" ||
          status === "CANCELED") &&
        (status === "BACKLOG" || predict(cycle) === cycle.id)
      );
    })
    .map(option);
  if (
    current &&
    predicted === current.id &&
    !options.some((option) => option.value === current.id)
  ) {
    options.push({
      value: current.id,
      label: t("number", { number: current.number }),
    });
  }

  let selected = predicted ?? "none";
  options.unshift({
    value: "none",
    label: target ? t("automatic", { number: target.number }) : t("none"),
  });
  if (predicted && predicted !== choice) {
    selected = "none";
    const inferred = periods.find((cycle) => cycle.id === predicted);
    if (inferred && predicted !== emptyTarget) {
      selected = "automatic";
      options.unshift({
        value: selected,
        label: t("automatic", { number: inferred.number }),
      });
    }
  }

  return (
    <>
      <PropertySelect
        icon={<Repeat2 aria-hidden />}
        variant={variant}
        className={variant === "field" ? "w-auto min-w-40" : undefined}
        label={t("field")}
        disabled={loading || disabled}
        items={options}
        value={selected}
        onValueChange={(id) => {
          if (id && id !== "automatic") onChange(id === "none" ? null : id);
        }}
      />
      {controls}
    </>
  );
}
