import { useTranslation } from "react-i18next";
import { StatusIcon } from "../../components/status-icon.js";

import type { ProjectStatusType } from "@/gql/graphql.js";

export function useProjectStatusNames() {
  const { t } = useTranslation("project");
  const categories = {
    BACKLOG: t("status.backlog"),
    PLANNED: t("status.planned"),
    STARTED: t("status.started"),
    COMPLETED: t("status.completed"),
    CANCELED: t("status.canceled"),
  };
  const defaultNames = {
    BACKLOG: "Backlog",
    PLANNED: "Planned",
    STARTED: "In progress",
    COMPLETED: "Completed",
    CANCELED: "Canceled",
  };
  return {
    categories,
    statusName: ({ name, type }: { name: string; type: ProjectStatusType }) =>
      name === defaultNames[type] ? categories[type] : name,
  };
}

export function ProjectStatusLabel({
  status,
}: {
  status: { name: string; type: ProjectStatusType; color: string };
}) {
  const { statusName } = useProjectStatusNames();
  return (
    <span className="inline-flex items-center gap-2 text-sm">
      <StatusIcon project status={status} />
      {statusName(status)}
    </span>
  );
}
