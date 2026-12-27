import { useTranslation } from "react-i18next";
import type { IssueSuggestionType } from "@/gql/graphql";

export function useSuggestionTypeLabels(): Record<IssueSuggestionType, string> {
  const { t } = useTranslation("issue");
  return {
    ASSIGNEE: t("assignee"),
    PROJECT: t("triage_intelligence.project"),
    LABEL: t("triage_intelligence.labels"),
    RELATED_ISSUE: t("triage_intelligence.related"),
    SIMILAR_ISSUE: t("triage_intelligence.duplicates"),
  };
}
