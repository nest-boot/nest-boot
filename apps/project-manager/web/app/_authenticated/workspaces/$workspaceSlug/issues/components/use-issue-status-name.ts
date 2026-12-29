import { useTranslation } from "react-i18next";
import type { IssueStatusType } from "@/gql/graphql.js";

export const issueStatusColors = {
  TRIAGE: "#f58232",
  BACKLOG: "#94a3b8",
  UNSTARTED: "#94a3b8",
  STARTED: "#eab308",
  COMPLETED: "#6366d9",
  CANCELED: "#94a3b8",
  DUPLICATE: "#94a3b8",
};

const initialNames = {
  TRIAGE: "Triage",
  BACKLOG: "Backlog",
  UNSTARTED: "Todo",
  STARTED: "In progress",
  COMPLETED: "Done",
  CANCELED: "Canceled",
  DUPLICATE: "Duplicate",
};

// Older built-in statuses share the same slate placeholder.
export function issueStatusColor(status: {
  type: IssueStatusType;
  name: string;
  color: string;
}) {
  return status.color === "#64748b" && status.name === initialNames[status.type]
    ? issueStatusColors[status.type]
    : status.color;
}

export function useIssueStatusName() {
  const { t } = useTranslation("issue");
  const defaults = {
    TRIAGE: t("status.triage"),
    BACKLOG: t("status.backlog"),
    UNSTARTED: t("status.todo"),
    STARTED: t("status.in_progress"),
    COMPLETED: t("status.done"),
    CANCELED: t("status.canceled"),
    DUPLICATE: t("status.duplicate"),
  };
  return ({ name, type }: { name: string; type: IssueStatusType }) =>
    name === initialNames[type] ? defaults[type] : name;
}
