import { useTranslation } from "react-i18next";
import {
  RadioGroup,
  RadioGroupItem,
} from "@/components/thread-ui/radio-group/index.js";
import { Checkbox } from "@/components/thread-ui/checkbox/index.js";
import { useDataView } from "@/hooks/use-data-view.js";
import { ResourceTable } from "./resource-table.js";
import { FormDialog } from "./form/form-dialog.js";
import type { DataViewOptions } from "@/hooks/use-data-view.js";
import type { DataFilterProps } from "@/components/thread-ui/data-filter/index.js";
import type { ComponentType, ReactNode } from "react";

type Selection<Row> =
  | {
      mode: "single";
      value: string | null;
      onChange: (value: string | null, row: Row) => void;
    }
  | {
      mode: "multiple";
      value: Array<string>;
      onChange: (value: Array<string>, row: Row) => void;
    };

export type ResourcePickerProps<Row extends { id: string }> = Selection<Row> & {
  source: Pick<
    DataViewOptions<Row>,
    | "scopeKey"
    | "requestKey"
    | "request"
    | "filters"
    | "search"
    | "pageSize"
    | "sort"
    | "defaultValue"
  >;
  title: string;
  onCancel: () => void;
  onConfirm: () => void;
  submitLabel?: string;
  pending?: boolean;
  summary?: ReactNode;
  feedback?: ReactNode;
  children?: ReactNode;
  label: string;
  empty: string;
  getLabel: (row: Row) => string;
  /** Optional field columns after the fixed selection and title. */
  columns?: DataViewOptions<Row>["columns"];
  renderItem?: (row: Row) => ReactNode;
  appliedIds?: ReadonlyArray<string>;
  Filter?: ComponentType<{ filterProps: DataFilterProps }>;
};

/** Controlled selection by ID. Search and pagination only change the visible rows. */
export function ResourcePicker<Row extends { id: string }>(
  props: ResourcePickerProps<Row>,
) {
  const {
    source,
    label,
    empty,
    getLabel,
    columns = [],
    renderItem,
    appliedIds = [],
    Filter,
  } = props;
  const { t } = useTranslation("common");
  const selected = new Set(
    props.mode === "multiple" ? props.value : [props.value],
  );
  const applied = new Set(appliedIds);

  function toggle(item: Row) {
    if (applied.has(item.id)) return;
    if (props.mode === "single") {
      if (props.value !== item.id) props.onChange(item.id, item);
    } else {
      props.onChange(
        selected.has(item.id)
          ? props.value.filter((id) => id !== item.id)
          : [...props.value, item.id],
        item,
      );
    }
  }

  const list = useDataView<Row>({
    pageSize: 10,
    ...source,
    columns: [
      {
        id: "title",
        getValue: getLabel,
        listSlot: "title",
        header: label,
        size: 240,
        render: (cell, { row: { original: item } }) => {
          const itemLabel = getLabel(item);
          return (
            <div {...cell} className="flex min-w-0 items-center gap-3">
              <span
                className="flex shrink-0"
                onClick={(event) => event.stopPropagation()}
              >
                {props.mode === "single" ? (
                  <RadioGroupItem
                    disabled={applied.has(item.id)}
                    value={item.id}
                  >
                    <span className="sr-only">{itemLabel}</span>
                  </RadioGroupItem>
                ) : (
                  <Checkbox
                    aria-label={itemLabel}
                    checked={selected.has(item.id) || applied.has(item.id)}
                    disabled={applied.has(item.id)}
                    onCheckedChange={() => toggle(item)}
                  />
                )}
              </span>
              {renderItem ? (
                renderItem(item)
              ) : (
                <span className="min-w-0 truncate" title={itemLabel}>
                  {itemLabel}
                </span>
              )}
            </div>
          );
        },
      },
      ...columns,
    ],
  });
  const hasSelection =
    props.mode === "multiple" ? props.value.length > 0 : props.value !== null;
  return (
    <FormDialog
      size="xl"
      title={props.title}
      pending={props.pending ?? false}
      disabled={!hasSelection}
      onCancel={props.onCancel}
      onConfirm={props.onConfirm}
      submitLabel={props.submitLabel ?? t("action.confirm")}
      summary={
        props.summary != null && (
          <span
            role="status"
            className="bg-muted me-auto max-w-full min-w-0 truncate rounded-full px-3 py-1 text-xs font-medium"
          >
            {props.summary}
          </span>
        )
      }
    >
      {props.children}
      <ResourceTable
        view={list}
        filterSize="sm"
        Filter={Filter}
        empty={empty}
        onRowClick={(row) => toggle(row.original)}
        renderBody={(body) => (
          <div
            key={list.data[0]?.id}
            className="max-h-[min(50dvh,32rem)] min-h-24 overflow-y-auto overscroll-contain"
          >
            {props.mode === "single" && !list.initialLoading && !list.error ? (
              <RadioGroup<string | null>
                aria-label={props.title}
                value={props.value}
                onValueChange={(id) => {
                  const item = list.data.find((row) => row.id === id);
                  if (item) toggle(item);
                }}
              >
                {body}
              </RadioGroup>
            ) : (
              body
            )}
          </div>
        )}
      />
      {props.feedback}
    </FormDialog>
  );
}
