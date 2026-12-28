import { Clock } from "lucide-react";
import { tv } from "tailwind-variants";
import { Button } from "@/components/thread-ui/button/index.js";
import { TimePicker } from "@/components/thread-ui/time-picker/index.js";
import { dateTimeValue, timeOnDay } from "../utils/data-filter-date-time.js";
import type { DateTimeBounds } from "../utils/data-filter-date-time.js";

const styles = tv({
  slots: {
    root: "grid min-w-0 gap-1",
    label: "text-xs text-muted-foreground",
    button: "w-full gap-1 px-2 tabular-nums",
    icon: "size-3.5 text-muted-foreground",
  },
})();

interface DataFilterTimeProps extends DateTimeBounds {
  date?: Date;
  label: string;
  onChange: (value: string) => void;
}

export function DataFilterTime({
  date,
  label,
  min,
  max,
  onChange,
}: DataFilterTimeProps) {
  const value = timeOnDay(date);
  return (
    <div className={styles.root()}>
      <span className={styles.label()}>{label}</span>
      <TimePicker
        align="center"
        aria-label={label}
        disabled={!date}
        max={timeOnDay(max, date)}
        min={timeOnDay(min, date)}
        showNow={false}
        value={value}
        render={
          <Button
            aria-label={value ? label + " " + value : label}
            className={styles.button()}
            disabled={!date}
            size="sm"
            type="button"
            variant="outline"
          >
            <Clock aria-hidden className={styles.icon()} />
            {value ?? "--:--:--"}
          </Button>
        }
        onValueChange={(time) => {
          const next = dateTimeValue(date, time, { min, max });
          if (next) onChange(next);
        }}
      />
    </div>
  );
}
