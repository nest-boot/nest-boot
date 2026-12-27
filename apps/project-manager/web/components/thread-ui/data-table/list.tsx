"use client";

import { useSyncExternalStore } from "react";
import { twMerge } from "tailwind-variants";
import type { ComponentProps, ReactNode } from "react";
import type { DataTableBaseColumnProps, DataTableProps } from "./types.js";

const narrowViewport = "(width < 48rem)";
function subscribeToViewport(notify: () => void) {
  const media = window.matchMedia(narrowViewport);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}
function isNarrowViewport() {
  return window.matchMedia(narrowViewport).matches;
}
function serverViewport() {
  return false;
}

export function useListLayout(variant: DataTableProps<object>["variant"]) {
  const narrow = useSyncExternalStore(
    subscribeToViewport,
    isNarrowViewport,
    serverViewport,
  );
  return variant === "list" || narrow;
}

type ListCell = {
  id: string;
  slot?: DataTableBaseColumnProps<object>["listSlot"];
  label: ReactNode;
  content: ReactNode;
};

const placement = {
  kicker: "order-first w-full text-muted-foreground text-xs",
  primary: "flex-1 basis-1/2 font-medium",
  inline: "order-1 max-w-full",
  secondary: "order-2 w-full text-muted-foreground",
  labeled:
    "order-3 flex w-full items-baseline justify-between gap-3 [&>:last-child]:min-w-0 [&>:last-child]:text-right",
};

export function DataListRow({
  cells,
  selected,
  ...props
}: Pick<ComponentProps<"li">, "onClick" | "onDragOver" | "onDrop"> & {
  cells: Array<ListCell>;
  selected: boolean;
}) {
  const selection = cells.find((cell) => cell.id === "$select");
  const actions = cells.find((cell) => cell.id === "$actions");
  return (
    <li
      {...props}
      data-state={selected ? "selected" : undefined}
      className={twMerge(
        "data-[state=selected]:bg-muted flex min-w-0 items-start gap-2 px-3 py-3 text-sm",
        props.onClick && "hover:bg-muted cursor-pointer",
      )}
    >
      {selection?.content}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 wrap-anywhere">
        {cells.map((cell) => {
          if (cell === selection || cell === actions) return null;
          const { slot = "labeled" } = cell;
          return (
            <div
              key={cell.id}
              data-list-slot={slot}
              className={twMerge("min-w-0", placement[slot])}
            >
              {slot === "labeled" && (
                <span className="text-muted-foreground">{cell.label}</span>
              )}
              {cell.content}
            </div>
          );
        })}
      </div>
      {actions && (
        <div onClick={(event) => event.stopPropagation()}>
          {actions.content}
        </div>
      )}
    </li>
  );
}
