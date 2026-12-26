import { useTranslation } from "react-i18next";

export const unsetPriority = "none";

export function priorityFromSelection(value: string): number | null {
  return value === unsetPriority || value === "" ? null : Number(value);
}

export function usePriorityOptions() {
  const { t } = useTranslation("common");
  return {
    label: t("field.priority"),
    options: [
      { value: unsetPriority, label: t("priority.none") },
      { value: "0", label: t("priority.urgent") },
      { value: "1", label: t("priority.high") },
      { value: "2", label: t("priority.medium") },
      { value: "3", label: t("priority.low") },
    ],
  };
}
