import { useTranslation } from "react-i18next";
import type { WorkflowStateType } from "@/gql/graphql";

export function useIssueStateName() {
  const { t } = useTranslation("issue");
  const defaults = {
    TRIAGE: { name: "Triage", translated: t("status_triage") },
    BACKLOG: { name: "Backlog", translated: t("status_backlog") },
    UNSTARTED: { name: "Todo", translated: t("status_todo") },
    STARTED: { name: "In progress", translated: t("status_in_progress") },
    COMPLETED: { name: "Done", translated: t("status_done") },
    CANCELED: { name: "Canceled", translated: t("status_canceled") },
    DUPLICATE: { name: "Duplicate", translated: t("status_duplicate") },
  };

  return ({ name, type }: { name: string; type: WorkflowStateType }) => {
    const initial = defaults[type];
    return initial.name === name ? initial.translated : name;
  };
}
