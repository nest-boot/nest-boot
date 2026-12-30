"use client";

import { useTranslation } from "react-i18next";
import { tv } from "tailwind-variants";
import type { ComponentProps } from "react";
import type { VariantProps } from "tailwind-variants";

const progressRingVariants = tv({
  slots: {
    root: "shrink-0",
    track: "stroke-muted-foreground/25",
    indicator: "stroke-current",
  },
  variants: {
    size: {
      sm: { root: "size-3" },
      default: { root: "size-4" },
      lg: { root: "size-5" },
    },
    color: {
      primary: { root: "text-primary" },
      red: { root: "text-red-600 dark:text-red-400" },
      orange: { root: "text-orange-600 dark:text-orange-400" },
      amber: { root: "text-amber-600 dark:text-amber-400" },
      yellow: { root: "text-yellow-600 dark:text-yellow-400" },
      lime: { root: "text-lime-600 dark:text-lime-400" },
      green: { root: "text-green-600 dark:text-green-400" },
      emerald: { root: "text-emerald-600 dark:text-emerald-400" },
      teal: { root: "text-teal-600 dark:text-teal-400" },
      cyan: { root: "text-cyan-600 dark:text-cyan-400" },
      sky: { root: "text-sky-600 dark:text-sky-400" },
      blue: { root: "text-blue-600 dark:text-blue-400" },
      indigo: { root: "text-indigo-600 dark:text-indigo-400" },
      violet: { root: "text-violet-600 dark:text-violet-400" },
      purple: { root: "text-purple-600 dark:text-purple-400" },
      fuchsia: { root: "text-fuchsia-600 dark:text-fuchsia-400" },
      pink: { root: "text-pink-600 dark:text-pink-400" },
      rose: { root: "text-rose-600 dark:text-rose-400" },
      slate: { root: "text-slate-600 dark:text-slate-400" },
      gray: { root: "text-gray-600 dark:text-gray-400" },
      zinc: { root: "text-zinc-600 dark:text-zinc-400" },
      neutral: { root: "text-neutral-600 dark:text-neutral-400" },
      stone: { root: "text-stone-600 dark:text-stone-400" },
    },
    indeterminate: { true: { root: "motion-safe:animate-spin" } },
  },
  defaultVariants: { size: "default", color: "primary" },
});

export type ProgressRingProps = Omit<
  ComponentProps<"svg">,
  | "children"
  | "color"
  | "value"
  | "aria-valuenow"
  | "aria-valuemin"
  | "aria-valuemax"
> &
  Pick<VariantProps<typeof progressRingVariants>, "size" | "color"> & {
    /** Percentage from 0 to 100, or null while progress is unknown. */
    value: number | null;
  };

export function ProgressRing({
  value,
  size,
  color,
  className,
  ...props
}: ProgressRingProps) {
  const { t } = useTranslation("thread-ui");
  const percent =
    value !== null && Number.isFinite(value)
      ? Math.min(100, Math.max(0, value))
      : undefined;
  const styles = progressRingVariants({
    size,
    color,
    indeterminate: percent === undefined,
  });

  return (
    <svg
      aria-label={t("primitives.progress", "Progress")}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={percent}
      className={styles.root({ className })}
      data-slot="progress-ring"
      fill="none"
      role="progressbar"
      strokeWidth={2.5}
      viewBox="0 0 20 20"
      {...props}
    >
      <circle className={styles.track()} cx={10} cy={10} r={8} />
      <circle
        className={styles.indicator()}
        cx={10}
        cy={10}
        pathLength={100}
        r={8}
        strokeDasharray={`${percent ?? 25} 100`}
        transform="rotate(-90 10 10)"
      />
    </svg>
  );
}
