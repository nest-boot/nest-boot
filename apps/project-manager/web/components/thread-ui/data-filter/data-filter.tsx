import { tv } from "tailwind-variants";
import { DataFilterViewSearch } from "./components/data-filter-view-search.js";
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
  views?: DataFilterViews;
  loading?: boolean;
  filters: Array<DataFilterField>;
  search?: false | DataFilterSearchProps;
  value?: DataFilterValue;
  defaultValue?: DataFilterValue;
  onChange?: (value: DataFilterValue) => void;
}

const filterStyles = tv({
  base: "*:data-[slot=data-filter-tag-list]:col-span-full",
  variants: {
    withViews: {
      true: "grid min-w-0 gap-2",
      false: [
        "grid grid-cols-1 items-center gap-2 has-[>[data-slot=data-filter-display]]:grid-cols-[minmax(0,1fr)_auto]",
        "*:data-[slot=data-filter-search]:min-w-0",
        "*:data-[slot=data-filter-display]:justify-self-end",
      ],
    },
  },
});

type DataFilterContentProps = Pick<
  DataFilterProps,
  "className" | "filters" | "loading" | "search" | keyof DataFilterDisplayProps
> & { views?: ResolvedDataFilterViews };

const DataFilterContent: FC<DataFilterContentProps> = ({
  className,
  loading,
  filters,
  search,
  views,
  ...displayOptions
}) => {
  const { value, setQuery } = useDataFilterContext();

  const combined = views && search !== false && filters.length > 0;
  const display = <DataFilterDisplay {...displayOptions} compact={!!views} />;
  const searchControl = (
    <>
      {combined ? (
        <DataFilterViewSearch {...search} loading={loading} />
      ) : (
        search !== false && (
          <DataFilterSearch
            {...search}
            loading={loading}
            value={value.query}
            onChange={setQuery}
          />
        )
      )}
    </>
  );
  return (
    <div
      className={filterStyles({ withViews: !!views, className })}
      data-slot="data-filter"
    >
      {views ? (
        <DataFilterViewBar
          display={display}
          value={value}
          views={views}
          defaultColumns={
            displayOptions.columns
              ? displayOptions.columns.defaultValue
              : undefined
          }
        >
          {searchControl}
        </DataFilterViewBar>
      ) : (
        <>
          {searchControl}
          {display}
        </>
      )}
      {!combined && filters.length > 0 && <DataFilterTagList />}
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
