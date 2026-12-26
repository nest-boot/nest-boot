import { useTranslation } from "react-i18next";
import type { IssueStatusType } from "@/gql/graphql";

export function useIssueStatusName() {
  const { t } = useTranslation("issue");
  const defaults = {
    TRIAGE: { name: "Triage", translated: t("status.triage") },
    BACKLOG: { name: "Backlog", translated: t("status.backlog") },
    UNSTARTED: { name: "Todo", translated: t("status.todo") },
    STARTED: { name: "In progress", translated: t("status.in_progress") },
    COMPLETED: { name: "Done", translated: t("status.done") },
    CANCELED: { name: "Canceled", translated: t("status.canceled") },
    DUPLICATE: { name: "Duplicate", translated: t("status.duplicate") },
  };

  return ({ name, type }: { name: string; type: IssueStatusType }) => {
    const initial = defaults[type];
    return initial.name === name ? initial.translated : name;
  };
}
