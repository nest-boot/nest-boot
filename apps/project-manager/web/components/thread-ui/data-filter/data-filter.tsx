"use client";

import { isEqual } from "lodash-es";
import { useState } from "react";
import { tv } from "tailwind-variants";
import { normalizeDataFilterValue } from "./utils/index.js";
import { DataFilterViewBar } from "./components/data-filter-view-bar.js";
import {
  DataFilterDisplay,
  DataFilterProvider,
  DataFilterSearch,
  DataFilterTagList,
  useDataFilterContext,
} from "./components/index.js";
import { useDataFilterViews } from "./use-data-filter-views.js";
import type { ResolvedDataFilterViews } from "./use-data-filter-views.js";
import type { FC } from "react";
import type { DataFilterSearchProps } from "./components/data-filter-search.js";
import type { DataFilterDisplayProps } from "./components/data-filter-display.js";
import type {
  DataFilterField,
  DataFilterValue,
  DataFilterViews,
} from "./types/index.js";

export interface DataFilterProps extends DataFilterDisplayProps {
  className?: string;
  size?: "default" | "sm";
  views?: DataFilterViews;
  loading?: boolean;
  filters: Array<DataFilterField>;
  search?: false | DataFilterSearchProps;
  value?: DataFilterValue;
  defaultValue?: DataFilterValue;
  onChange?: (value: DataFilterValue) => void;
}

const filterStyles = tv({ base: "group/filter min-w-0" });

type DataFilterContentProps = Pick<
  DataFilterProps,
  | "className"
  | "size"
  | "filters"
  | "loading"
  | "search"
  | keyof DataFilterDisplayProps
> & { views?: ResolvedDataFilterViews };

const DataFilterContent: FC<DataFilterContentProps> = ({
  className,
  size = "default",
  loading,
  filters,
  search,
  views,
  ...displayOptions
}) => {
  const { value, visibleFilters } = useDataFilterContext();
  const [expanded, setExpanded] = useState(false);
  const saved = normalizeDataFilterValue(views?.selected?.value).filter;
  // Only collapse fields that still match the saved view. Keep temporary edits
  // visible and leave the complete filter in the provider and request.
  const matching = visibleFilters.filter(
    ({ field }) =>
      Object.hasOwn(saved, field) && isEqual(saved[field], value.filter[field]),
  );
  const fixedFilters = views?.fixedFilters;
  const collapsed = expanded ? [] : matching;
  const tags = visibleFilters.filter((item) => !collapsed.includes(item));
  const tagProps = { tags, fixedFilters: expanded ? fixedFilters : undefined };
  const clear = views?.onClear;
  const onClear =
    clear &&
    (() =>
      clear(
        Object.fromEntries(
          collapsed.map(({ field }) => [field, value.filter[field]]),
        ),
      ));

  if (
    search === false &&
    !filters.length &&
    !views &&
    !(displayOptions.sort && displayOptions.sort.options.length) &&
    !(displayOptions.columns && displayOptions.columns.items.length)
  )
    return null;
  return (
    <div
      className={filterStyles({ className })}
      data-size={size}
      data-slot="data-filter"
    >
      <DataFilterViewBar
        display={<DataFilterDisplay {...displayOptions} />}
        loading={loading}
        expanded={expanded}
        onToggleFilters={
          matching.length || fixedFilters?.length
            ? () => setExpanded(!expanded)
            : undefined
        }
        onClear={search === false && tags.length ? onClear : undefined}
        value={value}
        views={views}
        defaultColumns={
          displayOptions.columns
            ? displayOptions.columns.defaultValue
            : undefined
        }
      >
        {search === false ? (
          filters.length > 0 || tagProps.fixedFilters?.length ? (
            <DataFilterTagList {...tagProps} />
          ) : null
        ) : (
          <DataFilterSearch {...search} {...tagProps} onClear={onClear} />
        )}
      </DataFilterViewBar>
    </div>
  );
};

export const DataFilter: FC<DataFilterProps> = ({
  defaultValue,
  filters,
  onChange,
  value,
  views,
  ...props
}) => {
  const resolvedViews = useDataFilterViews(views);
  return (
    <DataFilterProvider
      key={resolvedViews?.providerKey}
      defaultValue={resolvedViews?.selected?.value ?? defaultValue}
      filters={filters}
      value={value}
      onChange={onChange}
    >
      <DataFilterContent filters={filters} views={resolvedViews} {...props} />
    </DataFilterProvider>
  );
};
