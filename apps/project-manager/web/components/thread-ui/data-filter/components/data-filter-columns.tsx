import { Eye, EyeOff, GripVertical } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { tv } from "tailwind-variants";
import { dropdownItemVariants } from "@/components/thread-ui/common/index.js";
import { Button } from "@/components/thread-ui/button/index.js";
import { Select } from "@/components/thread-ui/select/index.js";
import type { DataFilterColumnsProps } from "./data-filter-display.js";

const styles = tv({
  slots: {
    hint: "sr-only",
    label: "truncate",
    icon: "size-4 shrink-0",
    root: "grid gap-0.5 p-2",
    row: [
      dropdownItemVariants(),
      "relative flex items-center rounded-lg px-1 hover:bg-muted data-dragging:bg-muted data-dragging:opacity-60 data-before:before:top-0 data-after:before:bottom-0 before:absolute before:inset-x-1 data-before:before:h-0.5 data-after:before:h-0.5 before:bg-primary",
    ],
    handle:
      "shrink-0 touch-none cursor-grab text-foreground/60 active:cursor-grabbing disabled:opacity-0",
    toggle:
      "flex min-w-0 flex-1 self-stretch cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[checked=false]:text-muted-foreground",
    select: "min-w-0 flex-1 px-2 py-1",
  },
})();

type Drag = { id: string; target: string };

export function DataFilterColumns({
  items,
  onReorder,
}: DataFilterColumnsProps) {
  const { t } = useTranslation("thread-ui");
  const hint = useId();
  const list = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag>();
  const movable = items
    .filter((item) => ("options" in item ? !!item.value : item.visible))
    .map(({ id }) => id);

  function targetAt(y: number) {
    let closest: string | undefined;
    let distance = Infinity;
    for (const row of list.current?.querySelectorAll<HTMLElement>(
      "[data-column-id]",
    ) ?? []) {
      const id = row.dataset.columnId;
      if (!id || !movable.includes(id)) continue;
      const rect = row.getBoundingClientRect();
      const delta = Math.abs(y - rect.top - rect.height / 2);
      if (delta < distance) {
        distance = delta;
        closest = id;
      }
    }
    return closest;
  }

  return (
    <div ref={list} className={styles.root()}>
      {onReorder && (
        <span className={styles.hint()} id={hint}>
          {t("dataFilter.views.reorderHint")}
        </span>
      )}
      {items.map((item) => {
        const { id, label } = item;
        const index = movable.indexOf(id);
        const target = drag?.target === id && drag.id !== id;
        const down = drag && movable.indexOf(drag.id) < index;
        return (
          <div
            key={id}
            className={styles.row()}
            data-after={(target && down) || undefined}
            data-before={(target && !down) || undefined}
            data-column-id={id}
            data-dragging={drag?.id === id || undefined}
          >
            {onReorder && (
              <Button
                aria-describedby={hint}
                aria-keyshortcuts="ArrowUp ArrowDown"
                className={styles.handle()}
                disabled={index < 0 || movable.length < 2}
                size="icon-sm"
                type="button"
                variant="ghost"
                aria-label={t("dataFilter.views.reorderColumn", {
                  name: label,
                })}
                onLostPointerCapture={() => setDrag(undefined)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setDrag(undefined);
                  if (event.key !== "ArrowUp" && event.key !== "ArrowDown")
                    return;
                  event.preventDefault();
                  const to =
                    movable[index + (event.key === "ArrowUp" ? -1 : 1)];
                  if (to) onReorder(id, to);
                }}
                onPointerDown={(event) => {
                  if (!event.isPrimary || event.button !== 0) return;
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setDrag({ id, target: id });
                }}
                onPointerMove={(event) => {
                  if (drag?.id !== id) return;
                  const to = targetAt(event.clientY);
                  if (to && to !== drag.target) setDrag({ id, target: to });
                }}
                onPointerUp={(event) => {
                  if (drag?.id !== id) return;
                  const to = targetAt(event.clientY);
                  setDrag(undefined);
                  if (to && id !== to) onReorder(id, to);
                }}
              >
                <GripVertical />
              </Button>
            )}
            {"options" in item ? (
              <Select<string>
                className={styles.select()}
                items={item.options}
                label={label}
                value={item.value}
                onValueChange={(value) => item.onChange(value ?? "")}
              />
            ) : (
              <button
                aria-checked={item.visible}
                className={styles.toggle()}
                role="checkbox"
                type="button"
                onClick={() => item.onChange(!item.visible)}
              >
                <span className={styles.label()}>{label}</span>
                {item.visible ? (
                  <Eye className={styles.icon()} />
                ) : (
                  <EyeOff className={styles.icon()} />
                )}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
