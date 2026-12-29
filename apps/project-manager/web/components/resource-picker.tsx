import { useTranslation } from "react-i18next";
import {
  RadioGroup,
  RadioGroupItem,
} from "@/components/thread-ui/radio-group/index.js";
import { useDataView } from "@/hooks/use-data-view.js";
import { ResourceTable } from "./resource-table.js";
import { FormDialog } from "./form/form-dialog.js";
import type { DataViewOptions } from "@/hooks/use-data-view.js";
import type { DataFilterProps } from "@/components/thread-ui/data-filter/index.js";
import type { ComponentType, ReactNode } from "react";

type Selection<Resource> =
  | {
      mode: "single";
      value: string | null;
      onChange: (value: string | null, resource: Resource) => void;
    }
  | {
      mode: "multiple";
      value: Array<string>;
      onChange: (value: Array<string>, selectedOnPage: Array<Resource>) => void;
    };

export type ResourcePickerProps<Resource extends { id: string }> =
  Selection<Resource> & {
    source: Pick<
      DataViewOptions<Resource>,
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
    getLabel: (resource: Resource) => string;
    /** Optional field columns after the fixed selection and title. */
    columns?: DataViewOptions<Resource>["columns"];
    renderItem?: (resource: Resource) => ReactNode;
    appliedIds?: ReadonlyArray<string>;
    Filter?: ComponentType<{ filterProps: DataFilterProps }>;
  };

/** Controlled selection by ID. Search and pagination only change the visible rows. */
export function ResourcePicker<Resource extends { id: string }>(
  props: ResourcePickerProps<Resource>,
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
  const applied = new Set(appliedIds);
  function choose(item: Resource) {
    if (
      props.mode === "single" &&
      !applied.has(item.id) &&
      props.value !== item.id
    )
      props.onChange(item.id, item);
  }

  const list = useDataView<Resource>({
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
              {props.mode === "single" && (
                <span
                  className="flex shrink-0"
                  onClick={(event) => event.stopPropagation()}
                >
                  <RadioGroupItem
                    disabled={applied.has(item.id)}
                    value={item.id}
                  >
                    <span className="sr-only">{itemLabel}</span>
                  </RadioGroupItem>
                </span>
              )}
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
  function handleSelectionChange(selectedOnPage: Array<Resource>) {
    if (props.mode !== "multiple") return;
    // Keep the original submission order, including choices hidden by paging or search.
    const visibleIds = new Set(list.data.map((resource) => resource.id));
    const selectedPageIds = new Set(
      selectedOnPage.map((resource) => resource.id),
    );
    const selectedIds = new Set(
      props.value.filter(
        (id) => !visibleIds.has(id) || selectedPageIds.has(id),
      ),
    );
    for (const id of selectedPageIds) selectedIds.add(id);
    props.onChange([...selectedIds], selectedOnPage);
  }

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
        onResourceClick={props.mode === "single" ? choose : undefined}
        selectedResourceIds={
          props.mode === "multiple"
            ? [...props.value, ...appliedIds]
            : undefined
        }
        isResourceSelectable={(resource) => !applied.has(resource.id)}
        getResourceSelectionLabel={getLabel}
        onResourceSelectionChange={
          props.mode === "multiple" ? handleSelectionChange : undefined
        }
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
                  const item = list.data.find((resource) => resource.id === id);
                  if (item) choose(item);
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
