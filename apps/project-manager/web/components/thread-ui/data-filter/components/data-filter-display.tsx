import { ArrowUpDown, Columns3 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { tv } from "tailwind-variants";
import { Button } from "@/components/thread-ui/button/index.js";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/thread-ui/popover/index.js";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/thread-ui/tabs/index.js";
import { DataFilterColumns } from "./data-filter-columns.js";
import { DataFilterSort } from "./data-filter-sort.js";
import type { DataFilterSortProps } from "./data-filter-sort.js";
import type { DataFilterSelectOption } from "../types/index.js";

interface ColumnChoice {
  options: Array<DataFilterSelectOption>;
  value: string;
  onChange: (value: string) => void;
}

export interface DataFilterColumnsProps {
  /** Visible IDs for presets and views created before column layouts. */
  defaultValue?: Array<string>;
  /** Move a visible column to the target column's position. */
  onReorder?: (id: string, target: string) => void;
  items: ReadonlyArray<
    { id: string; label: string } & (
      | { visible: boolean; onChange: (visible: boolean) => void }
      | ColumnChoice
    )
  >;
}

export interface DataFilterDisplayProps {
  sort?: false | DataFilterSortProps;
  columns?: false | DataFilterColumnsProps;
}

const styles = tv({
  slots: {
    root: "flex",
    icon: "size-4",
    button: "text-foreground/70",
    standalone: "shrink-0",
    sortPopup: "w-64 p-0",
    popup:
      "w-64 max-w-[calc(100vw-2rem)] max-h-[min(var(--available-height),28rem)] gap-0 overflow-y-auto overscroll-contain rounded-2xl p-0 ring-foreground/10",
    tabs: "gap-0",
    list: "sticky top-0 z-10 mx-2 mt-2 w-auto",
  },
})();

export function DataFilterDisplay({
  sort,
  columns,
  compact,
}: DataFilterDisplayProps & { compact: boolean }) {
  const { t } = useTranslation("thread-ui");
  const sorting = sort && sort.options.length > 0 && (
    <DataFilterSort {...sort} />
  );
  const columnList = columns && columns.items.length > 0 && (
    <DataFilterColumns {...columns} />
  );
  if (!sorting && !columnList) return null;
  const sortLabel = t("dataFilter.sort");
  const columnsLabel = t("dataFilter.views.columns");
  const label =
    sorting && columnList
      ? t("dataFilter.views.display")
      : sorting
        ? sortLabel
        : columnsLabel;
  const Icon = columnList ? Columns3 : ArrowUpDown;
  return (
    <div className={styles.root()} data-slot="data-filter-display">
      <Popover>
        <PopoverTrigger
          render={
            <Button
              aria-label={label}
              className={compact ? styles.button() : styles.standalone()}
              size={compact ? "icon-sm" : "icon"}
              variant={compact ? "ghost" : "outline"}
            >
              <Icon className={styles.icon()} />
            </Button>
          }
        />
        <PopoverContent
          align="end"
          className={columnList ? styles.popup() : styles.sortPopup()}
        >
          {sorting && columnList ? (
            <Tabs className={styles.tabs()} defaultValue="sort">
              <TabsList className={styles.list()}>
                <TabsTrigger value="sort">{sortLabel}</TabsTrigger>
                <TabsTrigger value="columns">{columnsLabel}</TabsTrigger>
              </TabsList>
              <TabsContent value="sort">{sorting}</TabsContent>
              <TabsContent value="columns">{columnList}</TabsContent>
            </Tabs>
          ) : (
            sorting || columnList
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}
