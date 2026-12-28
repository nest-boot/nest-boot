"use client";

import { twMerge } from "tailwind-variants";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/thread-ui/button/index.js";
import { ScrollArea } from "@/components/thread-ui/scroll-area/index.js";
import {
  buildHourOptions,
  buildTimeRange,
  clampTimeParts,
  formatTimeValue,
  isHourDisabled,
  isMinuteDisabled,
  isPeriodDisabled,
  isSecondDisabled,
  padTimeUnit,
  parseTimeValue,
  to12Hour,
  to24Hour,
} from "./time-utils.js";
import type { ComponentProps, FC, KeyboardEvent } from "react";
import type { TimeParts, TimePeriod } from "./time-utils.js";

export interface TimePanelProps extends Omit<
  ComponentProps<"div">,
  "defaultValue" | "onChange"
> {
  /** Controlled 24-hour time string ("HH:mm" or "HH:mm:ss"). */
  value?: string;
  /** Uncontrolled initial 24-hour time string ("HH:mm" or "HH:mm:ss"). */
  defaultValue?: string;
  /** Called whenever the hour, minute, second, or period changes. */
  onValueChange?: (value: string) => void;
  /** Earliest selectable 24-hour time ("HH:mm" or "HH:mm:ss"). */
  min?: string;
  /** Latest selectable 24-hour time ("HH:mm" or "HH:mm:ss"). */
  max?: string;
  /** Whether to show the seconds column. Defaults to true. */
  showSeconds?: boolean;
  /** Use 12-hour clock with an AM/PM period column. Defaults to false. */
  use12Hours?: boolean;
  /** Step interval for hours. Defaults to 1. */
  hourStep?: number;
  /** Step interval for minutes. Defaults to 1. */
  minuteStep?: number;
  /** Step interval for seconds. Defaults to 1. */
  secondStep?: number;
  /** Show compact column labels (Hr / Min / Sec). Defaults to true. */
  showColumnHeaders?: boolean;
  /** Disable all time selection columns. */
  disabled?: boolean;
}

interface TimeColumnOption<T extends number | string> {
  value: T;
  label: string;
  disabled?: boolean;
}

interface TimeColumnProps<T extends number | string> {
  label: string;
  headerLabel?: string;
  options: Array<TimeColumnOption<T>>;
  selectedValue?: T;
  disabled?: boolean;
  columnClassName?: string;
  onSelect: (value: T) => void;
}

function TimeColumn<T extends number | string>({
  label,
  headerLabel,
  options,
  selectedValue,
  disabled,
  columnClassName,
  onSelect,
}: TimeColumnProps<T>) {
  const columnRef = useRef<HTMLDivElement>(null);
  const hasScrolledRef = useRef(false);

  useEffect(() => {
    const root = columnRef.current;
    if (!root || selectedValue === undefined) {
      return;
    }

    const viewport = root.querySelector<HTMLElement>(
      '[data-slot="scroll-area-viewport"]',
    );
    const selectedButton = root.querySelector<HTMLElement>(
      '[data-selected="true"]',
    );

    if (!viewport || !selectedButton) {
      return;
    }

    const targetTop = Math.max(
      0,
      selectedButton.offsetTop -
        (viewport.clientHeight - selectedButton.offsetHeight) / 2,
    );

    if (typeof viewport.scrollTo === "function") {
      viewport.scrollTo({
        top: targetTop,
        behavior: hasScrolledRef.current ? "smooth" : "instant",
      });
    } else {
      viewport.scrollTop = targetTop;
    }
    hasScrolledRef.current = true;
  }, [selectedValue]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys = ["ArrowDown", "ArrowUp", "Home", "End"];
    if (!keys.includes(event.key)) {
      return;
    }

    const buttons = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>(
        "button:not(:disabled)",
      ),
    );
    if (buttons.length === 0) {
      return;
    }

    const currentIndex = buttons.indexOf(
      document.activeElement as HTMLButtonElement,
    );
    if (currentIndex === -1) {
      return;
    }

    event.preventDefault();
    let nextIndex = currentIndex;
    if (event.key === "ArrowDown") {
      nextIndex = (currentIndex + 1) % buttons.length;
    } else if (event.key === "ArrowUp") {
      nextIndex = (currentIndex - 1 + buttons.length) % buttons.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = buttons.length - 1;
    }

    buttons[nextIndex]?.focus();
  };

  return (
    <div
      ref={columnRef}
      aria-label={label}
      data-slot="time-panel-column"
      role="group"
      className={twMerge(
        "flex min-h-0 flex-1 flex-col",
        columnClassName ?? "min-w-16",
      )}
      onKeyDown={handleKeyDown}
    >
      {headerLabel && (
        <div
          aria-hidden="true"
          className="border-border text-muted-foreground flex h-9 shrink-0 items-center justify-center border-b text-xs font-medium select-none"
        >
          {headerLabel}
        </div>
      )}
      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col items-center gap-1 px-2.5 py-1.5">
          {options.map((option) => {
            const isSelected = selectedValue === option.value;
            const isDisabled = disabled || option.disabled;
            return (
              <Button
                key={String(option.value)}
                aria-pressed={isSelected}
                data-selected={isSelected ? "true" : undefined}
                disabled={isDisabled}
                size="sm"
                type="button"
                variant="ghost"
                className={twMerge(
                  "h-(--cell-size) w-full min-w-10 rounded-(--cell-radius) px-2 text-sm font-normal tabular-nums",
                  isSelected &&
                    "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground font-medium",
                )}
                onClick={() => onSelect(option.value)}
              >
                {option.label}
              </Button>
            );
          })}
        </div>
      </ScrollArea>
    </div>
  );
}

export const TimePanel: FC<TimePanelProps> = (allProps) => {
  const isControlled = Object.prototype.hasOwnProperty.call(allProps, "value");
  const {
    value: controlledValue,
    defaultValue,
    onValueChange,
    min,
    max,
    showSeconds = true,
    use12Hours = false,
    hourStep = 1,
    minuteStep = 1,
    secondStep = 1,
    showColumnHeaders = true,
    disabled = false,
    className,
    ...props
  } = allProps;
  const { t } = useTranslation("thread-ui");
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
  const currentValue = isControlled ? controlledValue : uncontrolledValue;

  const parsed = useMemo(() => parseTimeValue(currentValue), [currentValue]);
  const minParts = useMemo(() => parseTimeValue(min), [min]);
  const maxParts = useMemo(() => parseTimeValue(max), [max]);

  const selected12Hour = parsed ? to12Hour(parsed.hours) : undefined;
  const activePeriod: TimePeriod =
    selected12Hour?.period ??
    (minParts &&
    isPeriodDisabled(
      "am",
      minParts,
      maxParts,
      showSeconds,
      hourStep,
      minuteStep,
      secondStep,
    )
      ? "pm"
      : "am");

  const activeHour24 =
    parsed?.hours ?? (minParts ? minParts.hours : to24Hour(12, activePeriod));
  const activeMinute = parsed?.minutes ?? (minParts ? minParts.minutes : 0);

  const hourOptions = useMemo<Array<TimeColumnOption<number>>>(
    () =>
      buildHourOptions(use12Hours, hourStep).map((hour) => {
        const hour24 = use12Hours ? to24Hour(hour, activePeriod) : hour;
        return {
          value: hour,
          label: padTimeUnit(hour),
          disabled: isHourDisabled(
            hour24,
            minParts,
            maxParts,
            showSeconds,
            minuteStep,
            secondStep,
          ),
        };
      }),
    [
      activePeriod,
      hourStep,
      maxParts,
      minParts,
      minuteStep,
      secondStep,
      showSeconds,
      use12Hours,
    ],
  );

  const minuteOptions = useMemo<Array<TimeColumnOption<number>>>(
    () =>
      buildTimeRange(60, minuteStep).map((minute) => ({
        value: minute,
        label: padTimeUnit(minute),
        disabled: isMinuteDisabled(
          activeHour24,
          minute,
          minParts,
          maxParts,
          showSeconds,
          secondStep,
        ),
      })),
    [activeHour24, maxParts, minParts, minuteStep, secondStep, showSeconds],
  );

  const secondOptions = useMemo<Array<TimeColumnOption<number>>>(
    () =>
      buildTimeRange(60, secondStep).map((second) => ({
        value: second,
        label: padTimeUnit(second),
        disabled: isSecondDisabled(
          activeHour24,
          activeMinute,
          second,
          minParts,
          maxParts,
        ),
      })),
    [activeHour24, activeMinute, maxParts, minParts, secondStep],
  );

  const periodOptions = useMemo<Array<TimeColumnOption<TimePeriod>>>(
    () => [
      {
        value: "am",
        label: t("timePicker.am"),
        disabled: isPeriodDisabled(
          "am",
          minParts,
          maxParts,
          showSeconds,
          hourStep,
          minuteStep,
          secondStep,
        ),
      },
      {
        value: "pm",
        label: t("timePicker.pm"),
        disabled: isPeriodDisabled(
          "pm",
          minParts,
          maxParts,
          showSeconds,
          hourStep,
          minuteStep,
          secondStep,
        ),
      },
    ],
    [hourStep, maxParts, minParts, minuteStep, secondStep, showSeconds, t],
  );

  const updateParts = (patch: Partial<TimeParts>) => {
    const raw: TimeParts = {
      hours: patch.hours ?? parsed?.hours ?? minParts?.hours ?? 0,
      minutes: patch.minutes ?? parsed?.minutes ?? minParts?.minutes ?? 0,
      seconds: showSeconds
        ? (patch.seconds ?? parsed?.seconds ?? minParts?.seconds ?? 0)
        : 0,
    };
    const clamped = clampTimeParts(raw, minParts, maxParts, showSeconds, {
      hourStep,
      minuteStep,
      secondStep,
    });
    const formatted = formatTimeValue(clamped, showSeconds);
    if (!isControlled) {
      setUncontrolledValue(formatted);
    }
    onValueChange?.(formatted);
  };

  const handleHourSelect = (hour: number) => {
    if (use12Hours) {
      updateParts({ hours: to24Hour(hour, activePeriod) });
      return;
    }
    updateParts({ hours: hour });
  };

  const handlePeriodSelect = (period: TimePeriod) => {
    const hour12 = selected12Hour?.hour12 ?? 12;
    updateParts({ hours: to24Hour(hour12, period) });
  };

  return (
    <div
      data-disabled={disabled ? "true" : undefined}
      data-slot="time-panel"
      className={twMerge(
        "bg-background border-border divide-border flex h-72 w-fit divide-x overflow-hidden rounded-2xl border [--cell-radius:var(--radius-2xl)] [--cell-size:--spacing(8)] in-data-[slot=card-content]:bg-transparent in-data-[slot=date-time-panel]:rounded-none in-data-[slot=date-time-panel]:border-0 in-data-[slot=popover-content]:rounded-none in-data-[slot=popover-content]:border-0 in-data-[slot=popover-content]:bg-transparent",
        className,
      )}
      {...props}
    >
      <TimeColumn
        disabled={disabled}
        headerLabel={showColumnHeaders ? t("timePicker.hourShort") : undefined}
        label={t("timePicker.hours")}
        options={hourOptions}
        selectedValue={use12Hours ? selected12Hour?.hour12 : parsed?.hours}
        onSelect={handleHourSelect}
      />

      <TimeColumn
        disabled={disabled}
        label={t("timePicker.minutes")}
        options={minuteOptions}
        selectedValue={parsed?.minutes}
        headerLabel={
          showColumnHeaders ? t("timePicker.minuteShort") : undefined
        }
        onSelect={(minutes) => updateParts({ minutes })}
      />

      {showSeconds && (
        <TimeColumn
          disabled={disabled}
          label={t("timePicker.seconds")}
          options={secondOptions}
          selectedValue={parsed?.seconds}
          headerLabel={
            showColumnHeaders ? t("timePicker.secondShort") : undefined
          }
          onSelect={(seconds) => updateParts({ seconds })}
        />
      )}

      {use12Hours && (
        <TimeColumn
          columnClassName="min-w-18"
          disabled={disabled}
          label={t("timePicker.period")}
          options={periodOptions}
          selectedValue={selected12Hour?.period}
          headerLabel={
            showColumnHeaders ? t("timePicker.periodShort") : undefined
          }
          onSelect={handlePeriodSelect}
        />
      )}
    </div>
  );
};
