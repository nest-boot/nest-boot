import { CalendarDays } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PropertyChip } from "@/components/thread-ui/property-list/index.js";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/thread-ui/popover/index.js";

import { Button } from "@/components/thread-ui/button/index.js";
import { Input, InputControl } from "@/components/thread-ui/input/index.js";
import { workspaceToday } from "@/lib/workspace-date.js";

import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context.js";
import { WorkspaceDate } from "./workspace-date.js";

export function WorkspaceDateField({
  name,
  label,
  initialValue,
  value: controlledValue,
  onValueChange,
}: {
  name: string;
  label: string;
  initialValue?: string | null;
  value?: string;
  onValueChange?: (value: string) => void;
}) {
  const { t } = useTranslation("common");
  const { timezone } = useSelectedWorkspaceContext();
  const [localValue, setLocalValue] = useState(initialValue ?? "");
  const value = controlledValue ?? localValue;
  const setValue = onValueChange ?? setLocalValue;
  return (
    <div className="flex items-end gap-2">
      <Input
        className="min-w-0 flex-1"
        type="date"
        name={name}
        label={label}
        value={value}
        onChange={(event) => setValue(event.currentTarget.value)}
      />
      <Button
        type="button"
        variant="outline"
        aria-label={t("dates.set_today", { field: label })}
        onClick={() => setValue(workspaceToday(timezone))}
      >
        {t("dates.today")}
      </Button>
    </div>
  );
}

export function WorkspaceDateChip({
  name,
  label,
  initialValue,
  value: controlledValue,
  onValueChange,
  overdue,
  showLabel,
  disabled,
}: {
  name: string;
  label: string;
  initialValue?: string | null;
  value?: string;
  onValueChange?: (value: string) => void;
  overdue?: boolean;
  showLabel?: boolean;
  disabled?: boolean;
}) {
  const [localValue, setLocalValue] = useState(initialValue ?? "");
  const value = controlledValue ?? localValue;
  return (
    <>
      <InputControl
        type="hidden"
        name={name}
        value={value}
        disabled={disabled}
      />
      <Popover>
        <PopoverTrigger
          render={<PropertyChip icon={<CalendarDays aria-hidden />} />}
          aria-label={label}
          disabled={disabled}
        >
          {value && showLabel && <>{label} </>}
          {value ? <WorkspaceDate value={value} overdue={overdue} /> : label}
        </PopoverTrigger>
        <PopoverContent>
          <WorkspaceDateField
            name={name}
            label={label}
            value={value}
            onValueChange={onValueChange ?? setLocalValue}
          />
        </PopoverContent>
      </Popover>
    </>
  );
}
