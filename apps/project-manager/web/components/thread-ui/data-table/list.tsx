"use client";

import { useSyncExternalStore } from "react";
import { tv } from "tailwind-variants";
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

const listRow = tv({
  slots: {
    row: "data-[state=selected]:bg-muted flex min-w-0 items-start gap-2 px-3 py-3 text-sm",
    fields: "flex min-w-0 flex-1 flex-col gap-1 wrap-anywhere",
    title: "min-w-0 font-medium",
    field:
      "order-1 flex min-w-0 items-baseline justify-between gap-3 [&>:last-child]:min-w-0 [&>:last-child]:text-right",
    label: "text-muted-foreground",
    heading: "grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-2",
    menu: "-my-1.5 -me-1.5 flex",
  },
  variants: {
    clickable: { true: { row: "hover:bg-muted cursor-pointer" } },
    selectable: {
      true: {
        row: "[&>[data-slot=checkbox]]:mt-0.5",
        field: "has-[>:last-child:empty]:hidden",
      },
    },
  },
});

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
  const title = cells.find((cell) => cell.slot === "title");
  const styles = listRow({
    clickable: !!props.onClick,
    selectable: !!selection,
  });
  const actionMenu = actions && (
    <div className={styles.menu()} onClick={(event) => event.stopPropagation()}>
      {actions.content}
    </div>
  );
  return (
    <li
      {...props}
      data-state={selected ? "selected" : undefined}
      className={styles.row()}
    >
      {selection?.content}
      <div className={styles.fields()}>
        {cells.map((cell) => {
          if (cell === selection || cell === actions) return null;
          const { slot = "field" } = cell;
          const field = (
            <div key={cell.id} data-list-slot={slot} className={styles[slot]()}>
              {slot === "field" && (
                <span className={styles.label()}>{cell.label}</span>
              )}
              {cell.content}
            </div>
          );
          if (cell !== title || !actionMenu) return field;
          return (
            <div key={cell.id} className={styles.heading()}>
              {field}
              {actionMenu}
            </div>
          );
        })}
      </div>
      {!title && actionMenu}
    </li>
  );
}
