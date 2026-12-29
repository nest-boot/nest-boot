import { ChevronDown } from "lucide-react";
import { useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

import { tv } from "tailwind-variants";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/thread-ui/button/index.js";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/thread-ui/tooltip/index.js";
import {
  createDataFilterCondition,
  getDataFilterCondition,
  getDataFilterDefaultRenderValue,
  getDataFilterOperatorLabel,
  getDataFilterOperators,
  getDefaultDataFilterOperator,
  isEmpty,
  isEmptyDataFilterValue,
} from "../utils/index.js";
import { isFilterBackspace } from "../utils/is-filter-backspace.js";
import { useDataFilterContext } from "./data-filter-context.js";
import { DataFilterDefaultField } from "./data-filter-default-field.js";
import { DataFilterOperatorSelect } from "./data-filter-operator-select.js";
import { DataFilterRemoveAction } from "./data-filter-remove-action.js";
import {
  DataFilterPopover,
  DataFilterPopoverBody,
  DataFilterPopoverContent,
  DataFilterPopoverHeader,
  DataFilterPopoverTrigger,
} from "./data-filter-popover.js";
import type {
  DataFilterField,
  DataFilterItemBaseProps,
  DataFilterOperator,
  DataFilterViews,
} from "../types/index.js";
import type { FC, ReactNode, Ref, RefObject } from "react";

const tagStyles = tv({
  slots: {
    standalone: "max-w-72 min-w-0",
    trigger:
      "h-6 max-w-80 gap-0 rounded-md border-0 bg-muted p-0 text-sm font-normal focus-visible:ring-inset",
    field: "max-w-36 truncate px-1.5 group-data-[size=sm]/filter:px-1",
    value:
      "flex h-full min-w-0 items-center gap-1 rounded-md bg-primary/10 px-1.5 group-data-[size=sm]/filter:px-1 text-foreground dark:bg-primary/25",
    text: "truncate",
    more: "shrink-0",
  },
})();

export interface DataFilterTagsProps {
  tags: Array<DataFilterField>;
  fixedFilters?: DataFilterViews["fixedFilters"];
}

export function DataFilterFixedTags({
  fixedFilters,
}: Pick<DataFilterTagsProps, "fixedFilters">) {
  const { t } = useTranslation("thread-ui");
  return fixedFilters?.map(({ label, value }) => (
    <span
      key={label}
      data-slot="data-filter-fixed-tag"
      className={tagStyles.trigger({
        className: "inline-flex shrink-0 items-center whitespace-nowrap",
      })}
    >
      <span className={tagStyles.field()}>
        {label}
        <span className="@max-sm:sr-only">
          {" "}
          {getDataFilterOperatorLabel("$eq", t)}
        </span>
      </span>{" "}
      <span className={tagStyles.value()}>
        <span className={tagStyles.text()}>{value}</span>
      </span>
    </span>
  ));
}

interface DataFilterTagItemProps {
  inline?: boolean;
  activateRef?: Ref<() => void>;
  searchRef?: RefObject<HTMLInputElement | null>;
  item: DataFilterField;
  defaultOpen?: boolean;
  showRemoveAction?: boolean;
  onRemove?: () => void;
}

export const DataFilterTagItem: FC<DataFilterTagItemProps> = ({
  item,
  inline,
  activateRef,
  searchRef,
  defaultOpen,
  showRemoveAction = true,
  onRemove,
}) => {
  const { field, label } = item;
  const { t } = useTranslation("thread-ui");
  const {
    filterValues,
    selectOptionCache,
    setFilterValue,
    hideFilter,
    removeFilter,
  } = useDataFilterContext();
  const fieldValue = filterValues[field];
  const [open, setOpen] = useState(
    defaultOpen ?? isEmptyDataFilterValue(fieldValue),
  );
  const removed = useRef(false);
  useImperativeHandle(activateRef, () => () => setOpen(true), []);
  const trigger = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (inline && open)
      trigger.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [inline, open, fieldValue]);
  const operators = getDataFilterOperators(item);
  const getOperator = (value: unknown): DataFilterOperator => {
    const condition = getDataFilterCondition(value);
    const isEmptyCondition =
      condition.value === null &&
      (condition.operator === "$eq" || condition.operator === "$ne");

    return condition.operator &&
      (operators.includes(condition.operator) || isEmptyCondition)
      ? condition.operator
      : getDefaultDataFilterOperator(item);
  };
  const operator = getOperator(fieldValue);
  const rawValue = getDataFilterCondition(fieldValue).value;
  const renderValue = item.renderValue as
    | DataFilterItemBaseProps<unknown>["renderValue"]
    | undefined;

  const extra =
    inline && !renderValue && item.type === "select" && Array.isArray(rawValue)
      ? Math.max(0, rawValue.length - 3)
      : 0;
  const getDefaultValue = (value: unknown = rawValue): unknown => {
    return getDataFilterDefaultRenderValue({
      field,
      item,
      checkedLabel: t("dataFilter.checked"),
      operator,
      selectOptionCache: selectOptionCache[field],
      uncheckedLabel: t("dataFilter.unchecked"),
      value,
    });
  };

  const getValue = (): ReactNode => {
    if (rawValue === null) {
      return undefined;
    }

    if (isFieldValueEmpty || isEmpty(rawValue)) {
      return undefined;
    }

    return renderValue
      ? renderValue({ field, label, operator, value: rawValue })
      : String(getDefaultValue());
  };

  const handleOperatorChange = (
    nextOperator: DataFilterOperator,
    value: unknown,
  ) => {
    setFilterValue(field, createDataFilterCondition(nextOperator, value));
  };

  const handleValueChange = (value: unknown) => {
    setFilterValue(field, createDataFilterCondition(operator, value));
  };

  const remove = () => {
    removed.current = true;
    setOpen(false);
    if (onRemove) {
      onRemove();
    } else {
      removeFilter(field);
    }
  };

  const render = item.render as
    | DataFilterItemBaseProps<unknown>["render"]
    | undefined;
  const isFieldValueEmpty = isEmptyDataFilterValue(fieldValue);
  const value = getValue();
  const operatorLabel =
    rawValue === null && operator === "$eq"
      ? t("dataFilter.isEmpty")
      : rawValue === null && operator === "$ne"
        ? t("dataFilter.isNotEmpty")
        : getDataFilterOperatorLabel(operator, t);
  const shouldRenderContent = rawValue !== null;
  const labelValue = (
    <>
      {label} {operatorLabel}
      {value != null && value !== false && <> {value}</>}
    </>
  );

  return (
    <DataFilterPopover
      key={field}
      modal={true}
      open={open}
      onOpenChange={(open) => {
        setOpen(open);
        // Remove empty filters when their popover closes.
        if (!open && isFieldValueEmpty) {
          hideFilter(field);
        }
      }}
    >
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger
            render={
              <DataFilterPopoverTrigger
                render={
                  <Button
                    ref={trigger}
                    size="xs"
                    variant="secondary"
                    className={
                      inline ? tagStyles.trigger() : tagStyles.standalone()
                    }
                  >
                    {inline ? (
                      <>
                        <span className={tagStyles.field()}>
                          {label} {operatorLabel}
                        </span>{" "}
                        {value != null && value !== false && (
                          <span className={tagStyles.value()}>
                            <span className={tagStyles.text()}>
                              {extra && Array.isArray(rawValue)
                                ? String(getDefaultValue(rawValue.slice(0, 3)))
                                : value}
                            </span>
                            {extra > 0 && (
                              <span className={tagStyles.more()}>
                                {t("dataFilter.views.moreValues", {
                                  amount: extra,
                                })}
                              </span>
                            )}
                          </span>
                        )}
                      </>
                    ) : (
                      <>
                        <span className={tagStyles.text()}>{labelValue}</span>
                        <ChevronDown />
                      </>
                    )}
                  </Button>
                }
              />
            }
          />
          <TooltipContent>{labelValue}</TooltipContent>
        </Tooltip>
      </TooltipProvider>

      <DataFilterPopoverContent
        aria-label={label}
        finalFocus={() =>
          removed.current && searchRef ? searchRef.current : true
        }
        onKeyDown={(event) => {
          if (
            !inline ||
            !open ||
            !showRemoveAction ||
            !isFilterBackspace(event)
          )
            return;
          const target = event.target;
          // Nested editors and portalled menus own their own keystrokes.
          if (
            !(target instanceof HTMLElement) ||
            !event.currentTarget.contains(target) ||
            target.isContentEditable ||
            target.closest(
              "input, textarea, select, [role=textbox], [role=combobox]",
            )
          )
            return;
          event.preventDefault();
          event.stopPropagation();
          remove();
        }}
      >
        <DataFilterPopoverHeader>
          <DataFilterOperatorSelect
            item={item}
            operator={operator}
            value={rawValue}
            onChange={handleOperatorChange}
          />

          {showRemoveAction && <DataFilterRemoveAction onClick={remove} />}
        </DataFilterPopoverHeader>

        {shouldRenderContent && (
          <DataFilterPopoverBody>
            {render ? (
              render({
                operator,
                field: {
                  value: rawValue,
                  onChange: handleValueChange,
                },
              })
            ) : (
              <DataFilterDefaultField
                item={item}
                operator={operator}
                value={rawValue}
                onChange={handleValueChange}
              />
            )}
          </DataFilterPopoverBody>
        )}
      </DataFilterPopoverContent>
    </DataFilterPopover>
  );
};
