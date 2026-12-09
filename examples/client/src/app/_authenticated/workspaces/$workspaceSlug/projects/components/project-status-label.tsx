import { useTranslation } from "react-i18next";
import type { CSSProperties } from "react";

import type { ProjectStatusType } from "@/gql/graphql";

export function useProjectStatusNames() {
  const { t } = useTranslation("project");
  const categories = {
    BACKLOG: t("status_backlog"),
    PLANNED: t("status_planned"),
    STARTED: t("status_started"),
    COMPLETED: t("status_completed"),
    CANCELED: t("status_canceled"),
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
      <span
        aria-hidden="true"
        className="size-2 shrink-0 rounded-full bg-(--project-status-color)"
        style={{ "--project-status-color": status.color } as CSSProperties}
      />
      {statusName(status)}
    </span>
  );
}
