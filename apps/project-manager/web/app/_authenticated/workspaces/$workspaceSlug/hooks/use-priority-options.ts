import { useTranslation } from "react-i18next";

export const unsetPriority = "none";

export function priorityFromSelection(value: string): number | null {
  return value === unsetPriority || value === "" ? null : Number(value);
}

export function usePriorityOptions() {
  const { t } = useTranslation("issue");
  return {
    label: t("priority"),
    options: [
      { value: unsetPriority, label: t("priority_none") },
      { value: "0", label: t("priority_urgent") },
      { value: "1", label: t("priority_high") },
      { value: "2", label: t("priority_medium") },
      { value: "3", label: t("priority_low") },
    ],
  };
}
