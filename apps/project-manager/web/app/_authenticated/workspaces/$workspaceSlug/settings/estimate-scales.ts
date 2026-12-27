import { useTranslation } from "react-i18next";
import { IssueEstimationType } from "@/gql/graphql.js";

export function useEstimateScales() {
  const { t } = useTranslation("issue");
  return {
    [IssueEstimationType.NOT_USED]: t("estimate.off"),
    [IssueEstimationType.LINEAR]: t("estimate.linear"),
    [IssueEstimationType.FIBONACCI]: t("estimate.fibonacci"),
    [IssueEstimationType.EXPONENTIAL]: t("estimate.exponential"),
    [IssueEstimationType.T_SHIRT]: t("estimate.tshirt"),
  };
}
