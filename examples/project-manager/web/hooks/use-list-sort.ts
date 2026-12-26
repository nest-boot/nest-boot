import { useTranslation } from "react-i18next";
import type { DataFilterSortProps } from "@/components/thread-ui/data-filter/index.js";

const ascending = ["ASC", "DESC"] as const;
const descending = ["DESC", "ASC"] as const;
const directions = {
  CREATED_AT: descending,
  ID: descending,
  NAME: ascending,
  FILENAME: ascending,
  LAST_USED_AT: descending,
  REVOKED_AT: descending,
  UPDATED_AT: descending,
  PRIORITY: ascending,
  ESTIMATE: descending,
  DUE_DATE: ascending,
  POSITION: ["ASC"],
  NUMBER: descending,
} as const;

export function useListSort(
  fields: ReadonlyArray<keyof typeof directions> = ["CREATED_AT", "ID"],
): DataFilterSortProps {
  const { t } = useTranslation("thread-ui");
  return {
    options: fields.flatMap((field) =>
      directions[field].map((direction) => ({
        field,
        direction,
        fieldLabel: t(`dataFilter.fields.${field}`),
        directionLabel:
          direction === "ASC"
            ? t("dataFilter.ascending")
            : t("dataFilter.descending"),
      })),
    ),
  };
}
