import { useTranslation } from "react-i18next";

export const unsetPriority = "none";

export function priorityFromSelection(value: string): number | null {
  return value === unsetPriority || value === "" ? null : Number(value);
}

export function usePriorityOptions() {
  const { t } = useTranslation("common");
  const options = [
    { value: unsetPriority, label: t("priority.none") },
    { value: "0", label: t("priority.urgent") },
    { value: "1", label: t("priority.high") },
    { value: "2", label: t("priority.medium") },
    { value: "3", label: t("priority.low") },
  ];
  return {
    label: t("field.priority"),
    options,
    format: (value: number | null) =>
      options.find((item) => item.value === String(value ?? unsetPriority))
        ?.label,
  };
}
