import { ArrowDown, ArrowUp } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { tv } from "tailwind-variants";
import { RadioGroup } from "@/components/thread-ui/radio-group/index.js";
import { Separator } from "@/components/thread-ui/separator/index.js";
import {
  getDataFilterSortFieldChoices,
  getDataFilterSortOptionByKey,
} from "../utils/index.js";
import { useDataFilterContext } from "./data-filter-context.js";
import type {
  DataFilterSortOptions,
  DataFilterSortValue,
} from "../types/index.js";

const sortStyles = tv({
  slots: {
    fields: "p-3 pb-2",
    directions: "p-1",
    direction:
      "flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm transition-colors disabled:pointer-events-none disabled:opacity-50 aria-pressed:bg-accent aria-pressed:text-accent-foreground aria-[pressed=false]:text-muted-foreground aria-[pressed=false]:hover:bg-accent/50",
    icon: "size-3.5",
  },
})();

export interface DataFilterSortProps {
  options: Array<DataFilterSortOptions>;
}

export function DataFilterSort({ options }: DataFilterSortProps) {
  const { value, setOrderBy } = useDataFilterContext();
  const { t } = useTranslation("thread-ui");
  // A route change can still be pending when the user picks a direction.
  const [draft, setDraft] = useState<DataFilterSortValue>();
  const selected = draft ?? value.orderBy;
  function choose({ field, direction }: DataFilterSortValue) {
    setDraft({ field, direction });
    setOrderBy({ field, direction });
  }

  const selectedKey = selected?.field ?? "";
  const selectedDirection = selected?.direction ?? "DESC";

  const fieldChoices = useMemo(() => {
    return getDataFilterSortFieldChoices(options, selected);
  }, [options, selected]);

  const selectedFieldChoice = fieldChoices.find((choice) => {
    return choice.option.field === selectedKey;
  });
  const selectedValue = selectedFieldChoice?.key;

  const directionChoices = useMemo(() => {
    return options.filter((option) => option.field === selectedKey);
  }, [options, selectedKey]);

  const handleFieldChange = (value: string) => {
    const option = getDataFilterSortOptionByKey(options, value);

    if (!option) {
      return;
    }

    choose(option);
  };

  return (
    <div>
      <div className={sortStyles.fields()}>
        <RadioGroup
          aria-label={t("dataFilter.sortField", "Sort field")}
          value={selectedValue}
          items={fieldChoices.map(({ key, option }) => ({
            label: option.fieldLabel,
            value: key,
            disabled: option.disabled,
          }))}
          onValueChange={(val) => handleFieldChange(val)}
        />
      </div>

      {directionChoices.length > 1 && (
        <>
          <Separator />
          <div className={sortStyles.directions()}>
            {directionChoices.map((option) => {
              const isActive = option.direction === selectedDirection;
              return (
                <button
                  key={`${option.field}:${option.direction}`}
                  aria-pressed={isActive}
                  className={sortStyles.direction()}
                  disabled={option.disabled}
                  type="button"
                  onClick={() => choose(option)}
                >
                  {option.direction === "ASC" ? (
                    <ArrowUp className={sortStyles.icon()} />
                  ) : (
                    <ArrowDown className={sortStyles.icon()} />
                  )}
                  {option.directionLabel}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
