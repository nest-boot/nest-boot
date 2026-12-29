import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import type { DataFilterSortProps } from "@/components/thread-ui/data-filter/index.js";

const ascending = ["ASC", "DESC"] as const;
const descending = ["DESC", "ASC"] as const;

function sortFields(t: TFunction) {
  return {
    CREATED_AT: [t("field.created_at"), descending],
    ID: [t("field.id"), descending],
    TITLE: [t("field.title"), ascending],
    NAME: [t("field.name"), ascending],
    FILENAME: [t("field.filename"), ascending],
    LAST_USED_AT: [t("field.last_used_at"), descending],
    REVOKED_AT: [t("field.revoked_at"), descending],
    UPDATED_AT: [t("field.updated_at"), descending],
    PRIORITY: [t("field.priority"), ascending],
    ESTIMATE: [t("field.estimate"), descending],
    DUE_DATE: [t("field.due_date"), ascending],
    POSITION: [t("field.position"), ["ASC"]],
    SUB_ISSUE_POSITION: [t("field.position"), ["ASC"]],
    NUMBER: [t("field.issue_number"), descending],
  } as const;
}

type SortField = keyof ReturnType<typeof sortFields>;

export function useListSort(
  fields: ReadonlyArray<SortField> = ["CREATED_AT", "ID"],
  labels: Partial<Record<SortField, string>> = {},
): DataFilterSortProps {
  const { t } = useTranslation(["common", "thread-ui"]);
  const definitions = sortFields(t);
  return {
    options: fields.flatMap((field) => {
      const [label, directions] = definitions[field];
      return directions.map((direction) => ({
        field,
        direction,
        fieldLabel: labels[field] ?? label,
        directionLabel:
          direction === "ASC"
            ? t("thread-ui:dataFilter.ascending")
            : t("thread-ui:dataFilter.descending"),
      }));
    }),
  };
}
