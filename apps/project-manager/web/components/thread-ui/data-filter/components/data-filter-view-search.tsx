import { Autocomplete } from "@base-ui/react/autocomplete";
import { CirclePlus, Search } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { tv } from "tailwind-variants";
import { Button } from "@/components/thread-ui/button/index.js";
import { Spinner } from "@/components/thread-ui/spinner/index.js";
import { useDataFilterContext } from "./data-filter-context.js";
import { DataFilterTagItem } from "./data-filter-tag-item.js";
import type { DataFilterSearchProps } from "./data-filter-search.js";

const styles = tv({
  slots: {
    root: "flex min-w-0 flex-1 items-center",
    leading: "size-6 shrink-0 rounded-full text-foreground/65",
    icon: "size-4",
    rail: "min-w-0 flex-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [--left:0px] [--right:0px] data-[left=true]:[--left:12px] data-[right=true]:[--right:12px] [mask-image:linear-gradient(to_right,transparent,black_var(--left),black_calc(100%_-_var(--right)),transparent)]",
    track: "flex h-8 w-max min-w-full items-center gap-1 px-1",
    add: "size-6 text-foreground/60",
    input:
      "h-7 w-0 min-w-2 flex-1 focus:min-w-16 data-filled:min-w-16 bg-transparent text-[13px] outline-none placeholder:text-foreground/75 focus:placeholder:text-transparent",
    positioner: "z-50",
    popup:
      "max-h-[min(var(--available-height),292px)] w-64 max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain rounded-2xl bg-popover p-1 text-popover-foreground shadow-lg ring-1 ring-foreground/10",
    item: "flex min-h-9 cursor-default items-center rounded-xl px-2 text-[13px] select-none data-highlighted:bg-accent pointer-fine:min-h-7",
  },
})();

function updateEdges(rail: HTMLDivElement) {
  rail.dataset.left = String(rail.scrollLeft > 1);
  rail.dataset.right = String(
    rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 1,
  );
}

export function DataFilterViewSearch({
  loading,
  placeholder,
  maxLength,
  "aria-label": label,
}: DataFilterSearchProps & { loading?: boolean }) {
  const { t } = useTranslation("thread-ui");
  const {
    value: { query },
    setQuery,
    hiddenFilters,
    visibleFilters,
    setFilterVisible,
  } = useDataFilterContext();
  const input = useRef<HTMLInputElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [added, setAdded] = useState<Array<string>>([]);
  const ordered = [...visibleFilters].sort(
    (a, b) => added.indexOf(a.field) - added.indexOf(b.field),
  );
  const [draft, setDraft] = useState<string>();
  const [open, setOpen] = useState(false);
  const text = draft ?? query;
  const hasTags = visibleFilters.length > 0;

  useLayoutEffect(() => {
    const node = rail.current;
    if (!node || !track.current) return;
    const observer = new ResizeObserver(() => updateEdges(node));
    observer.observe(node);
    observer.observe(track.current);
    return () => observer.disconnect();
  }, []);
  function revealInput() {
    const node = rail.current;
    if (node) node.scrollLeft = node.scrollWidth;
  }
  function startSearch() {
    input.current?.focus();
    revealInput();
    setOpen(true);
  }
  function commit() {
    if (text !== query) setQuery(text);
    setDraft(undefined);
    setOpen(false);
  }
  return (
    <Autocomplete.Root
      mode="none"
      value={text}
      open={open && hiddenFilters.length > 0}
      onOpenChange={(next, details) => {
        if (details.reason !== "input-change") setOpen(next);
      }}
      onValueChange={(next, details) => {
        if (details.reason === "item-press") return;
        setDraft(next);
        setOpen(!next);
      }}
    >
      <div data-slot="data-filter-search" className={styles.root()}>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          className={styles.leading()}
          aria-label={t("dataFilter.views.search")}
          onClick={startSearch}
        >
          {loading ? (
            <Spinner className={styles.icon()} />
          ) : (
            <Search className={styles.icon()} />
          )}
        </Button>
        <div
          ref={rail}
          data-slot="data-filter-scroll"
          className={styles.rail()}
          onScroll={(event) => updateEdges(event.currentTarget)}
        >
          <div ref={track} className={styles.track()}>
            {ordered.map((item) => (
              <DataFilterTagItem key={item.field} item={item} inline />
            ))}
            {hasTags && hiddenFilters.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className={styles.add()}
                aria-label={t("dataFilter.addFilter")}
                onClick={startSearch}
              >
                <CirclePlus className={styles.icon()} />
              </Button>
            )}
            <Autocomplete.Input
              ref={input}
              data-filled={text ? "" : undefined}
              aria-label={label ?? t("dataFilter.search")}
              placeholder={
                hasTags ? "" : (placeholder ?? t("dataFilter.views.search"))
              }
              className={styles.input()}
              maxLength={maxLength}
              onClick={startSearch}
              onFocus={revealInput}
              onBlur={(event) => {
                commit();
                if (rail.current && !rail.current.contains(event.relatedTarget))
                  rail.current.scrollLeft = 0;
              }}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return;
                if (
                  event.key === "Enter" &&
                  !event.currentTarget.hasAttribute("aria-activedescendant")
                ) {
                  event.preventDefault();
                  commit();
                }
              }}
            />
          </div>
        </div>
      </div>
      <Autocomplete.Portal>
        <Autocomplete.Positioner
          className={styles.positioner()}
          align="start"
          alignOffset={-8}
          sideOffset={4}
        >
          <Autocomplete.Popup className={styles.popup()}>
            <Autocomplete.List>
              {hiddenFilters.map(({ field, label }) => (
                <Autocomplete.Item
                  key={field}
                  value={field}
                  className={styles.item()}
                  onClick={() => {
                    commit();
                    setAdded((current) => [
                      ...current.filter((key) => key !== field),
                      field,
                    ]);
                    setFilterVisible(field, true);
                  }}
                >
                  {label}
                </Autocomplete.Item>
              ))}
            </Autocomplete.List>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  );
}
