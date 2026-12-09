import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/thread-ui/button";
import { Input } from "@/components/thread-ui/input";
import { workspaceToday } from "@/lib/workspace-date";

import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";

export function WorkspaceDateField({
  name,
  label,
  initialValue,
}: {
  name: string;
  label: string;
  initialValue?: string | null;
}) {
  const { t } = useTranslation("common");
  const { timezone } = useSelectedWorkspaceContext();
  const [value, setValue] = useState(initialValue ?? "");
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
