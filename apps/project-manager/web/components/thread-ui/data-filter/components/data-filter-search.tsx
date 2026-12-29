import { Autocomplete } from "@base-ui/react/autocomplete";
import { CirclePlus, CircleX, Search } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { tv } from "tailwind-variants";
import { dropdownItemVariants } from "@/components/thread-ui/common/index.js";
import { Button } from "@/components/thread-ui/button/index.js";
import { isFilterBackspace } from "../utils/is-filter-backspace.js";
import { useDataFilterContext } from "./data-filter-context.js";
import {
  DataFilterFixedTags,
  DataFilterTagItem,
} from "./data-filter-tag-item.js";
import type { DataFilterTagsProps } from "./data-filter-tag-item.js";
import type { ComponentPropsWithRef, ComponentType } from "react";

export interface DataFilterSearchProps {
  /** Wait after typing before committing a query. Set to 0 for immediate updates. */
  debounceMs?: number;
  /** Use the host combobox input for search-only bars. */
  inputComponent?: ComponentType<ComponentPropsWithRef<"input">>;
  placeholder?: string;
  maxLength?: number;
}

const styles = tv({
  slots: {
    root: "flex min-w-0 flex-1 items-center",
    clear:
      "hidden group-data-[size=sm]/filter:size-6 text-foreground/65 group-focus-within/search:inline-flex",
    leading: "size-6 shrink-0 rounded-full text-foreground/65",
    icon: "size-4 group-data-[size=sm]/filter:size-3.5",
    rail: "min-w-0 flex-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [--left:0px] [--right:0px] data-[left=true]:[--left:12px] data-[right=true]:[--right:12px] [mask-image:linear-gradient(to_right,transparent,black_var(--left),black_calc(100%_-_var(--right)),transparent)]",
    track:
      "flex h-8 group-data-[size=sm]/filter:h-6 w-max min-w-full items-center gap-1 px-1",
    add: "size-6 text-foreground/60",
    input:
      "h-7 group-data-[size=sm]/filter:h-6 w-0 min-w-2 flex-1 focus:min-w-16 data-filled:min-w-16 bg-transparent text-sm outline-none placeholder:text-foreground/75 focus:placeholder:text-transparent",
    positioner: "z-50",
    popup:
      "max-h-[min(var(--available-height),292px)] w-64 max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain rounded-2xl bg-popover p-1 text-popover-foreground shadow-lg ring-1 ring-foreground/10",
    item: [
      dropdownItemVariants(),
      "flex cursor-default items-center rounded-xl px-2 text-sm select-none data-highlighted:bg-accent",
    ],
  },
})();

function updateEdges(rail: HTMLDivElement) {
  rail.dataset.left = String(rail.scrollLeft > 1);
  rail.dataset.right = String(
    rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 1,
  );
}

export function DataFilterSearch({
  placeholder,
  maxLength,
  debounceMs = 500,
  inputComponent,
  tags,
  fixedFilters,
  onClear,
}: DataFilterSearchProps &
  DataFilterTagsProps & {
    onClear?: () => void;
  }) {
  const { t } = useTranslation("thread-ui");
  const {
    value: { query },
    setQuery,
    hiddenFilters,
    setFilterVisible,
  } = useDataFilterContext();
  const input = useRef<HTMLInputElement>(null);
  const activateLastTag = useRef<(() => void) | null>(null);
  const rail = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [added, setAdded] = useState<Array<string>>([]);
  const ordered = [...tags].sort(
    (a, b) => added.indexOf(a.field) - added.indexOf(b.field),
  );
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string>();
  const composing = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef(setQuery);
  useLayoutEffect(() => {
    latest.current = setQuery;
  }, [setQuery]);

  function cancel() {
    clearTimeout(timer.current);
    timer.current = undefined;
  }
  const [previousQuery, setPreviousQuery] = useState(query);
  if (previousQuery !== query) {
    setPreviousQuery(query);
    setDraft(undefined);
  }
  useLayoutEffect(() => cancel, [query]);

  function update(next: string) {
    cancel();
    setDraft(next);
    setOpen(!next);
    if (composing.current || next === query) return;
    if (!next || debounceMs <= 0) {
      setQuery(next);
      return;
    }
    timer.current = setTimeout(() => {
      timer.current = undefined;
      latest.current(next);
    }, debounceMs);
  }
  const text = draft ?? query;
  const hasTags = tags.length > 0 || !!fixedFilters?.length;
  const prompt = t(
    hasTags || hiddenFilters.length
      ? "dataFilter.views.search"
      : "dataFilter.search",
  );

  const name = placeholder || prompt;
  const Input = !hasTags && !hiddenFilters.length && inputComponent;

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
    if (composing.current) return;
    if (timer.current !== undefined) {
      cancel();
      setQuery(text);
    }
    setOpen(false);
  }
  const inputProps = {
    ref: input,
    "aria-label": name,
    className: styles.input(),
    "data-filled": text ? "" : undefined,
    maxLength,
    placeholder: hasTags ? "" : name,
    onClick: startSearch,
    onFocus: revealInput,
    onCompositionStart() {
      composing.current = true;
      cancel();
    },
    onCompositionEnd(event) {
      composing.current = false;
      update(event.currentTarget.value);
    },
    onBlur(event) {
      commit();
      if (rail.current && !rail.current.contains(event.relatedTarget))
        rail.current.scrollLeft = 0;
    },
    onKeyDown(event) {
      if (event.nativeEvent.isComposing || composing.current) return;
      if (
        isFilterBackspace(event) &&
        !event.currentTarget.value &&
        activateLastTag.current
      ) {
        event.preventDefault();
        setOpen(false);
        activateLastTag.current();
        return;
      }
      if (
        event.key === "Enter" &&
        !event.currentTarget.hasAttribute("aria-activedescendant")
      ) {
        event.preventDefault();
        commit();
      }
    },
  } satisfies ComponentPropsWithRef<"input"> & { "data-filled"?: string };
  const bar = (
    <div className={styles.root()} data-slot="data-filter-search">
      <Button
        aria-label={prompt}
        className={styles.leading()}
        size="icon-sm"
        tabIndex={hasTags || hiddenFilters.length ? undefined : -1}
        type="button"
        variant="ghost"
        onClick={startSearch}
      >
        <Search className={styles.icon()} />
      </Button>
      <div
        ref={rail}
        className={styles.rail()}
        data-slot="data-filter-scroll"
        onScroll={(event) => updateEdges(event.currentTarget)}
      >
        <div ref={track} className={styles.track()}>
          <DataFilterFixedTags fixedFilters={fixedFilters} />
          {ordered.map((item, index) => (
            <DataFilterTagItem
              key={item.field}
              inline
              item={item}
              activateRef={
                index === ordered.length - 1 ? activateLastTag : undefined
              }
              searchRef={input}
            />
          ))}
          {hasTags && hiddenFilters.length > 0 && (
            <Button
              aria-label={t("dataFilter.addFilter")}
              className={styles.add()}
              size="icon-xs"
              type="button"
              variant="ghost"
              onClick={startSearch}
            >
              <CirclePlus className={styles.icon()} />
            </Button>
          )}
          {Input ? (
            <Input
              {...inputProps}
              value={text}
              onChange={(event) => update(event.currentTarget.value)}
            />
          ) : (
            <Autocomplete.Input {...inputProps} />
          )}
        </div>
      </div>
      {(text || (onClear && tags.length > 0)) && (
        <Button
          aria-label={t("dataFilter.views.clear")}
          className={styles.clear()}
          size="icon-sm"
          type="button"
          variant="ghost"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            cancel();
            setDraft(undefined);
            setOpen(false);
            if (onClear) onClear();
            else if (query) setQuery("");
            input.current?.focus();
          }}
        >
          <CircleX />
        </Button>
      )}
    </div>
  );
  if (Input) return bar;
  return (
    <Autocomplete.Root
      mode="none"
      open={open && hiddenFilters.length > 0}
      value={text}
      onOpenChange={(next, details) => {
        if (details.reason !== "input-change") setOpen(next);
      }}
      onValueChange={(next, details) => {
        if (details.reason !== "item-press") update(next);
      }}
    >
      {bar}
      <Autocomplete.Portal>
        <Autocomplete.Positioner
          align="start"
          alignOffset={-8}
          className={styles.positioner()}
          sideOffset={4}
        >
          <Autocomplete.Popup className={styles.popup()}>
            <Autocomplete.List>
              {hiddenFilters.map(({ field, label }) => (
                <Autocomplete.Item
                  key={field}
                  className={styles.item()}
                  value={field}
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
