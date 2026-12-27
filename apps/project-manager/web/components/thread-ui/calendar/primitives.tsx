"use client";

import { tv, twMerge } from "tailwind-variants";
import * as React from "react";
import { DayPicker, getDefaultClassNames } from "react-day-picker";

import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/thread-ui/button/index.js";
import type { CustomComponents, DayButton, Locale } from "react-day-picker";

const calendarVariants = tv({
  base: [
    "group/calendar bg-background p-3 [--cell-radius:var(--radius-2xl)] [--cell-size:--spacing(8)] in-data-[slot=card-content]:bg-transparent in-data-[slot=popover-content]:bg-transparent",
    String.raw`rtl:**:[.rdp-button\_next>svg]:rotate-180`,
    String.raw`rtl:**:[.rdp-button\_previous>svg]:rotate-180`,
  ],
});
const navigationButtonVariants = tv({
  base: "size-(--cell-size) p-0 select-none aria-disabled:opacity-50",
});
const rootVariants = tv({ base: "w-fit" });
const monthsVariants = tv({ base: "relative flex flex-col gap-4 md:flex-row" });
const monthVariants = tv({ base: "flex w-full flex-col gap-4" });
const navVariants = tv({
  base: "absolute inset-x-0 top-0 flex w-full items-center justify-between gap-1",
});
const monthCaptionVariants = tv({
  base: "flex h-(--cell-size) w-full items-center justify-center px-(--cell-size)",
});
const dropdownsVariants = tv({
  base: "flex h-(--cell-size) w-full items-center justify-center gap-1.5 text-sm font-medium",
});
const dropdownRootVariants = tv({ base: "relative rounded-(--cell-radius)" });
const dropdownVariants = tv({ base: "absolute inset-0 bg-popover opacity-0" });
const captionLabelVariants = tv({
  base: "font-medium select-none",
  variants: {
    plain: {
      true: "text-sm",
      false:
        "flex items-center gap-1 rounded-(--cell-radius) text-sm [&>svg]:size-3.5 [&>svg]:text-muted-foreground",
    },
  },
  defaultVariants: { plain: false },
});
const monthGridVariants = tv({ base: "w-full border-collapse" });
const weekdaysVariants = tv({ base: "flex" });
const weekdayVariants = tv({
  base: "flex-1 rounded-(--cell-radius) text-[0.8rem] font-normal text-muted-foreground select-none",
});
const weekVariants = tv({ base: "mt-2 flex w-full" });
const weekNumberHeaderVariants = tv({ base: "w-(--cell-size) select-none" });
const weekNumberVariants = tv({
  base: "text-[0.8rem] text-muted-foreground select-none",
});
const dayVariants = tv({
  base: "group/day relative aspect-square h-full w-full rounded-(--cell-radius) p-0 text-center select-none [&:last-child[data-selected=true]_button]:rounded-r-(--cell-radius)",
  variants: {
    weekNumber: {
      true: "[&:nth-child(2)[data-selected=true]_button]:rounded-l-(--cell-radius)",
      false:
        "[&:first-child[data-selected=true]_button]:rounded-l-(--cell-radius)",
    },
  },
  defaultVariants: { weekNumber: false },
});
const rangeStartVariants = tv({
  base: "relative isolate z-0 rounded-l-(--cell-radius) bg-muted after:absolute after:inset-y-0 after:right-0 after:w-4 after:bg-muted",
});
const rangeMiddleVariants = tv({ base: "rounded-none" });
const rangeEndVariants = tv({
  base: "relative isolate z-0 rounded-r-(--cell-radius) bg-muted after:absolute after:inset-y-0 after:left-0 after:w-4 after:bg-muted",
});
const todayVariants = tv({
  base: "rounded-(--cell-radius) bg-muted text-foreground data-[selected=true]:rounded-none",
});
const outsideVariants = tv({
  base: "text-muted-foreground aria-selected:text-muted-foreground",
});
const disabledVariants = tv({ base: "text-muted-foreground opacity-50" });
const hiddenVariants = tv({ base: "invisible" });
const chevronVariants = tv({ base: "size-4" });
const weekNumberContainerVariants = tv({
  base: "flex size-(--cell-size) items-center justify-center text-center",
});
const calendarDayButtonVariants = tv({
  base: "relative isolate z-10 flex aspect-square size-auto w-full min-w-(--cell-size) flex-col gap-1 border-0 leading-none font-normal group-data-[focused=true]/day:relative group-data-[focused=true]/day:z-10 group-data-[focused=true]/day:border-ring group-data-[focused=true]/day:ring-[3px] group-data-[focused=true]/day:ring-ring/50 data-[range-end=true]:rounded-(--cell-radius) data-[range-end=true]:rounded-r-(--cell-radius) data-[range-end=true]:bg-primary data-[range-end=true]:text-primary-foreground data-[range-middle=true]:rounded-none data-[range-middle=true]:bg-muted data-[range-middle=true]:text-foreground data-[range-start=true]:rounded-(--cell-radius) data-[range-start=true]:rounded-l-(--cell-radius) data-[range-start=true]:bg-primary data-[range-start=true]:text-primary-foreground data-[selected-single=true]:bg-primary data-[selected-single=true]:text-primary-foreground dark:hover:text-foreground [&>span]:text-xs [&>span]:opacity-70",
});

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  captionLayout = "label",
  buttonVariant = "ghost",
  locale,
  formatters,
  components,
  ...props
}: React.ComponentProps<typeof DayPicker> & {
  buttonVariant?: React.ComponentProps<typeof Button>["variant"];
}) {
  const defaultClassNames = getDefaultClassNames();

  return (
    <DayPicker
      captionLayout={captionLayout}
      className={calendarVariants({ className })}
      locale={locale}
      showOutsideDays={showOutsideDays}
      classNames={{
        root: rootVariants({ className: defaultClassNames.root }),
        months: monthsVariants({ className: defaultClassNames.months }),
        month: monthVariants({ className: defaultClassNames.month }),
        nav: navVariants({ className: defaultClassNames.nav }),
        button_previous: twMerge(
          buttonVariants({ variant: buttonVariant }),
          navigationButtonVariants(),
          defaultClassNames.button_previous,
        ),
        button_next: twMerge(
          buttonVariants({ variant: buttonVariant }),
          navigationButtonVariants(),
          defaultClassNames.button_next,
        ),
        month_caption: monthCaptionVariants({
          className: defaultClassNames.month_caption,
        }),
        dropdowns: dropdownsVariants({
          className: defaultClassNames.dropdowns,
        }),
        dropdown_root: dropdownRootVariants({
          className: defaultClassNames.dropdown_root,
        }),
        dropdown: dropdownVariants({ className: defaultClassNames.dropdown }),
        caption_label: captionLabelVariants({
          plain: captionLayout === "label",
          className: defaultClassNames.caption_label,
        }),
        month_grid: monthGridVariants({
          className: defaultClassNames.month_grid,
        }),
        weekdays: weekdaysVariants({ className: defaultClassNames.weekdays }),
        weekday: weekdayVariants({ className: defaultClassNames.weekday }),
        week: weekVariants({ className: defaultClassNames.week }),
        week_number_header: weekNumberHeaderVariants({
          className: defaultClassNames.week_number_header,
        }),
        week_number: weekNumberVariants({
          className: defaultClassNames.week_number,
        }),
        day: dayVariants({
          weekNumber: props.showWeekNumber,
          className: defaultClassNames.day,
        }),
        range_start: rangeStartVariants({
          className: defaultClassNames.range_start,
        }),
        range_middle: rangeMiddleVariants({
          className: defaultClassNames.range_middle,
        }),
        range_end: rangeEndVariants({ className: defaultClassNames.range_end }),
        today: todayVariants({ className: defaultClassNames.today }),
        outside: outsideVariants({ className: defaultClassNames.outside }),
        disabled: disabledVariants({ className: defaultClassNames.disabled }),
        hidden: hiddenVariants({ className: defaultClassNames.hidden }),
        ...classNames,
      }}
      components={{
        Root: ({
          className,
          rootRef,
          ...props
        }: React.ComponentProps<CustomComponents["Root"]>) => {
          return (
            <div
              ref={rootRef}
              className={className}
              data-slot="calendar"
              {...props}
            />
          );
        },
        Chevron: ({
          className,
          orientation,
          ...props
        }: React.ComponentProps<CustomComponents["Chevron"]>) => {
          if (orientation === "left") {
            return (
              <ChevronLeftIcon
                className={chevronVariants({ className })}
                {...props}
              />
            );
          }

          if (orientation === "right") {
            return (
              <ChevronRightIcon
                className={chevronVariants({ className })}
                {...props}
              />
            );
          }

          return (
            <ChevronDownIcon
              className={chevronVariants({ className })}
              {...props}
            />
          );
        },
        DayButton: ({ ...props }) => (
          <CalendarDayButton locale={locale} {...props} />
        ),
        WeekNumber: ({ children, ...props }) => {
          return (
            <td {...props}>
              <div className={weekNumberContainerVariants()}>{children}</div>
            </td>
          );
        },
        ...components,
      }}
      formatters={{
        formatMonthDropdown: (date) =>
          date.toLocaleString(locale?.code, { month: "short" }),
        ...formatters,
      }}
      {...props}
    />
  );
}

function CalendarDayButton({
  className,
  day,
  modifiers,
  locale,
  ...props
}: React.ComponentProps<typeof DayButton> & { locale?: Partial<Locale> }) {
  const defaultClassNames = getDefaultClassNames();

  const ref = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => {
    if (modifiers.focused) ref.current?.focus();
  }, [modifiers.focused]);

  return (
    <Button
      data-day={day.date.toLocaleDateString(locale?.code)}
      data-range-end={modifiers.range_end}
      data-range-middle={modifiers.range_middle}
      data-range-start={modifiers.range_start}
      size="icon"
      variant="ghost"
      className={twMerge(
        calendarDayButtonVariants(),
        defaultClassNames.day,
        className,
      )}
      data-selected-single={
        modifiers.selected &&
        !modifiers.range_start &&
        !modifiers.range_end &&
        !modifiers.range_middle
      }
      {...props}
    />
  );
}

export { Calendar, CalendarDayButton };
