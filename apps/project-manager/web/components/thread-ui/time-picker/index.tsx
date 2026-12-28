"use client";

import { twMerge } from "tailwind-variants";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/thread-ui/button/index.js";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/thread-ui/popover/index.js";
import { TimePanel } from "./time-panel.js";
import {
  formatTimeValue,
  getCurrentTimeParts,
  isTimeInRange,
  parseTimeValue,
} from "./time-utils.js";
import type { ComponentProps, FC } from "react";
import type { TimePanelProps } from "./time-panel.js";

export { TimePanel } from "./time-panel.js";
export type { TimePanelProps } from "./time-panel.js";
export {
  clampTimeParts,
  formatTimeValue,
  isTimeInRange,
  padTimeUnit,
  parseTimeValue,
  to12Hour,
  to24Hour,
} from "./time-utils.js";
export type { TimeParts, TimePeriod } from "./time-utils.js";

export interface TimePickerProps
  extends
    TimePanelProps,
    Pick<ComponentProps<typeof PopoverTrigger>, "render">,
    Pick<ComponentProps<typeof PopoverContent>, "align"> {
  /** Controlled open state of the popover. */
  open?: boolean;
  /** Uncontrolled initial open state of the popover. */
  defaultOpen?: boolean;
  /** Called when the popover open state changes. */
  onOpenChange?: (open: boolean) => void;
  /** Show the "Now" shortcut button in the popover footer. Defaults to true. */
  showNow?: boolean;
}

export const TimePicker: FC<TimePickerProps> = (allProps) => {
  const isOpenControlled = Object.prototype.hasOwnProperty.call(
    allProps,
    "open",
  );
  const isValueControlled = Object.prototype.hasOwnProperty.call(
    allProps,
    "value",
  );
  const {
    render,
    "aria-label": label,
    align = "start",
    open: controlledOpen,
    defaultOpen = false,
    onOpenChange,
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
    showNow = true,
    disabled = false,
    className,
    ...panelProps
  } = allProps;
  const { t } = useTranslation("thread-ui");
  const panelRef = useRef<HTMLDivElement>(null);
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const open = isOpenControlled ? controlledOpen : uncontrolledOpen;

  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
  const currentValue = isValueControlled ? controlledValue : uncontrolledValue;

  const minParts = useMemo(() => parseTimeValue(min), [min]);
  const maxParts = useMemo(() => parseTimeValue(max), [max]);

  const isNowDisabled =
    disabled ||
    !isTimeInRange(
      getCurrentTimeParts(showSeconds),
      minParts,
      maxParts,
      showSeconds,
    );

  const setOpen = (nextOpen: boolean) => {
    if (!isOpenControlled) {
      setUncontrolledOpen(nextOpen);
    }
    onOpenChange?.(nextOpen);
  };

  const handleValueChange = (nextValue: string) => {
    if (!isValueControlled) {
      setUncontrolledValue(nextValue);
    }
    onValueChange?.(nextValue);
  };

  const handleNow = () => {
    const nowParts = getCurrentTimeParts(showSeconds);
    if (!isTimeInRange(nowParts, minParts, maxParts, showSeconds)) {
      return;
    }
    handleValueChange(formatTimeValue(nowParts, showSeconds));
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={render} />
      <PopoverContent
        align={align}
        aria-label={label}
        initialFocus={panelRef}
        className={twMerge(
          "w-auto gap-0 overflow-hidden rounded-2xl p-0",
          className,
        )}
      >
        <TimePanel
          {...panelProps}
          ref={panelRef}
          className="w-full outline-none"
          disabled={disabled}
          hourStep={hourStep}
          max={max}
          min={min}
          minuteStep={minuteStep}
          secondStep={secondStep}
          showColumnHeaders={showColumnHeaders}
          showSeconds={showSeconds}
          tabIndex={-1}
          use12Hours={use12Hours}
          value={currentValue}
          onValueChange={handleValueChange}
        />

        <div className="border-border flex items-center justify-between gap-2 border-t px-3 py-2">
          {showNow ? (
            <Button
              disabled={isNowDisabled}
              size="sm"
              type="button"
              variant="ghost"
              onClick={handleNow}
            >
              {t("timePicker.now")}
            </Button>
          ) : (
            <span />
          )}
          <Button
            disabled={disabled}
            size="sm"
            type="button"
            onClick={() => setOpen(false)}
          >
            {t("timePicker.confirm")}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
};
