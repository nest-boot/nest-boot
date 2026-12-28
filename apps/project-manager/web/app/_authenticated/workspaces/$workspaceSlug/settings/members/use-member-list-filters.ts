import dayjs from "dayjs";
import { t } from "i18next";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { WorkspaceMemberStatus, WorkspaceMemberType } from "@/gql/graphql.js";
import type { DataFilterField } from "@/components/thread-ui/data-filter/index.js";

export const getStatusLabel = (
  status: WorkspaceMemberStatus | null | undefined,
) => {
  if (!status) return null;

  switch (status) {
    case WorkspaceMemberStatus.ACTIVE:
      return t("workspace-member:status.active");
    case WorkspaceMemberStatus.DISABLED:
      return t("workspace-member:status.disabled");
    default:
      return status;
  }
};

export function useMemberListFilters(joined: string) {
  const { t } = useTranslation();
  return useMemo<Array<DataFilterField>>(() => {
    return [
      {
        label: t("common:field.person_name"),
        field: "name",
        type: "input",
        maxLength: 255,
        placeholder: t("workspace-member:filter.items.name.placeholder"),
        operators: ["$eq"],
        defaultOperator: "$eq",
      },
      {
        label: t("common:field.email"),
        field: "email",
        type: "input",
        maxLength: 255,
        placeholder: t("workspace-member:filter.items.email.placeholder"),
        operators: ["$eq"],
        defaultOperator: "$eq",
      },
      {
        label: t("workspace-member:table.type"),
        field: "type",
        type: "select",
        options: Object.values(WorkspaceMemberType).map((type) => ({
          value: type,
          label:
            type === WorkspaceMemberType.SERVICE_ACCOUNT
              ? t("workspace-member:type.service_account")
              : t("workspace-member:type.user"),
        })),
        operators: ["$in"],
        defaultOperator: "$in",
      },
      {
        label: t("common:field.status"),
        field: "status",
        type: "select",
        options: Object.values(WorkspaceMemberStatus).map((status) => ({
          label: getStatusLabel(status) ?? status,
          value: status,
        })),
        operators: ["$in"],
        defaultOperator: "$in",
      },
      {
        label: joined,
        field: "created_at",
        type: "date-picker",
        max: dayjs().toISOString(),
        operators: ["$gte", "$lte"],
        defaultOperator: "$gte",
      },
    ];
  }, [joined, t]);
}
