"use client";

import { useState } from "react";
import { Badge } from "@/components/thread-ui/badge/index.js";
import { ProgressRing } from "@/components/thread-ui/progress-ring/index.js";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/thread-ui/tooltip/index.js";
import type { BadgeProps } from "@/components/thread-ui/badge/index.js";
import type { ReactElement, ReactNode } from "react";

export type StatusBadgeProps = BadgeProps & {
  /** Percentage from 0 to 100. Omit for a text-only status. */
  progress?: number | null;
  /** Optional detail shown instead of the default percentage. */
  tooltip?: ReactNode;
};

export function StatusBadge({
  children,
  color = "gray",
  progress,
  tooltip,
  ...props
}: StatusBadgeProps) {
  const percent =
    progress != null && Number.isFinite(progress)
      ? Math.max(0, Math.min(100, progress))
      : null;
  const badge = (
    <Badge {...props} color={color}>
      {percent != null && (
        <ProgressRing
          color={color}
          data-icon="inline-start"
          size="sm"
          value={percent}
        />
      )}
      {children}
    </Badge>
  );
  const content = tooltip ?? (percent == null ? null : `${percent}%`);
  return content == null ? (
    badge
  ) : (
    <StatusTooltip badge={badge} content={content} />
  );
}

function StatusTooltip({
  badge,
  content,
}: {
  badge: ReactElement;
  content: ReactNode;
}) {
  const [trigger, setTrigger] = useState<"touch" | "hoverOrFocus" | null>(null);

  return (
    <Tooltip
      open={trigger !== null}
      onOpenChange={(open, { reason }) => {
        // A tap can produce a synthetic mouseleave immediately after the click.
        if (trigger === "touch" && reason === "trigger-hover") return;
        setTrigger(open ? "hoverOrFocus" : null);
      }}
    >
      <TooltipTrigger
        render={badge}
        tabIndex={0}
        closeOnClick={false}
        onClick={({ nativeEvent }) => {
          if (
            nativeEvent instanceof PointerEvent &&
            nativeEvent.pointerType === "touch"
          ) {
            setTrigger(trigger === "touch" ? null : "touch");
          }
        }}
      />
      <TooltipContent role="tooltip">{content}</TooltipContent>
    </Tooltip>
  );
}
