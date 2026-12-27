import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { twMerge } from "tailwind-variants";
import { RadioGroup } from "@/components/thread-ui/radio-group/index.js";
import { Button } from "@/components/thread-ui/button/index.js";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/thread-ui/popover/index.js";
import { Separator } from "@/components/thread-ui/separator/index.js";
import {
  getDataFilterSortFieldChoices,
  getDataFilterSortOptionByKey,
} from "../utils/index.js";
import type { FC } from "react";
import type {
  DataFilterSortOptions,
  DataFilterSortValue,
} from "../types/index.js";

export interface DataFilterSortProps {
  options: Array<DataFilterSortOptions>;
}

interface DataFilterSortViewProps extends DataFilterSortProps {
  selected?: DataFilterSortValue;
  onChange?: (selected: DataFilterSortValue) => void;
}

export const DataFilterSort: FC<DataFilterSortViewProps> = ({
  options,
  selected: committed,
  onChange,
}) => {
  const { t } = useTranslation("thread-ui");
  // A route change can still be pending when the user picks a direction.
  const [draft, setDraft] = useState<DataFilterSortValue>();
  const selected = draft ?? committed;
  function choose({ field, direction }: DataFilterSortValue) {
    setDraft({ field, direction });
    onChange?.({ field, direction });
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
    <div className="flex" data-slot="data-filter-sort">
      <Popover
        onOpenChange={(open) => {
          if (!open) setDraft(undefined);
        }}
      >
        <PopoverTrigger
          render={
            <Button
              aria-label={t("dataFilter.sort", "Sort")}
              className="shrink-0"
              size="icon"
              variant="outline"
            >
              <ArrowUpDown className="size-4" />
            </Button>
          }
        />
        <PopoverContent align="end" className="w-64 p-0">
          <div>
            <div className="p-3 pb-2">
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
                <div className="p-1">
                  {directionChoices.map((option) => {
                    const isActive = option.direction === selectedDirection;
                    return (
                      <button
                        key={`${option.field}:${option.direction}`}
                        disabled={option.disabled}
                        aria-pressed={isActive}
                        type="button"
                        className={twMerge(
                          "flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm transition-colors",
                          option.disabled && "pointer-events-none opacity-50",
                          isActive
                            ? "bg-accent text-accent-foreground"
                            : "hover:bg-accent/50 text-muted-foreground",
                        )}
                        onClick={() => choose(option)}
                      >
                        {option.direction === "ASC" ? (
                          <ArrowUp className="size-3.5" />
                        ) : (
                          <ArrowDown className="size-3.5" />
                        )}
                        {option.directionLabel}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
};
