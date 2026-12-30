"use client";

import { Combobox as BaseCombobox } from "@base-ui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Combobox,
  ComboboxContent,
  ComboboxItem,
  ComboboxList,
} from "@/components/thread-ui/combobox/index.js";
import { DataFilter } from "@/components/thread-ui/data-filter/index.js";
import type { ReactElement, ReactNode } from "react";

export type PropertyOption = { value: string; label: string; icon?: ReactNode };
export type PropertySearch = {
  query: string;
  onQueryChange: (query: string) => void;
  loadMore?: (() => void) | null;
  loadMoreLabel?: string;
  loading: boolean;
  error?: string;
};

export function PropertyCombobox({
  label,
  value,
  items,
  onValueChange,
  disabled,
  search,
  footer,
  trigger,
  placeholderValue,
}: {
  label: string;
  value: string;
  items: Array<PropertyOption>;
  onValueChange: (value: string) => void;
  disabled?: boolean;
  search: PropertySearch;
  footer?: ReactNode;
  trigger: (selected?: PropertyOption) => ReactElement;
  placeholderValue?: string;
}) {
  const { t } = useTranslation("common");
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  // A draft selection can be outside the first page once the query resets.
  const [draft, setDraft] = useState<PropertyOption>();
  const selected =
    items.find((item) => item.value === value) ??
    (draft?.value === value ? draft : undefined);
  const { query, onQueryChange, loading, error } = search;
  const term = input.trim();
  const waiting = query !== term;
  const options = waiting
    ? []
    : !query && selected && !items.includes(selected)
      ? [...items, selected]
      : items;
  const placeholder = t("query.search_field", { field: label });

  return (
    <Combobox<PropertyOption>
      items={options}
      filter={null}
      disabled={disabled}
      value={selected ?? null}
      isItemEqualToValue={(a, b) => a.value === b.value}
      onValueChange={(item) => {
        if (!item) return;
        setDraft(item);
        onValueChange(item.value);
      }}
      inputValue={input}
      onInputValueChange={setInput}
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setDraft(selected);
        } else {
          setInput("");
          if (query) onQueryChange("");
        }
      }}
    >
      <BaseCombobox.Trigger
        aria-label={label}
        render={trigger(selected)}
        title={selected?.label}
      >
        {placeholderValue ?? selected?.label ?? label}
      </BaseCombobox.Trigger>
      <ComboboxContent
        align="end"
        aria-label={label}
        className="flex w-72 max-w-[min(var(--available-width),calc(100vw-1.5rem))] min-w-0 flex-col"
      >
        <div className="border-b px-3 py-2">
          {open && (
            <DataFilter
              size="sm"
              filters={[]}
              search={{ placeholder, inputComponent: BaseCombobox.Input }}
              loading={loading}
              onChange={({ query }) => onQueryChange(query.trim())}
            />
          )}
        </div>
        <ComboboxList className="min-h-0 text-start">
          {(item: PropertyOption) => (
            <ComboboxItem key={item.value} value={item}>
              {item.icon}
              <span className="wrap-anywhere">{item.label}</span>
            </ComboboxItem>
          )}
        </ComboboxList>
        {(waiting || loading || (!options.length && !error)) && (
          <p role="status" className="text-muted-foreground px-3 py-3 text-sm">
            {waiting || loading ? t("query.loading") : t("query.no_matches")}
          </p>
        )}
        {!waiting && !loading && footer && (
          <div className="border-t p-1.5">{footer}</div>
        )}
      </ComboboxContent>
    </Combobox>
  );
}
