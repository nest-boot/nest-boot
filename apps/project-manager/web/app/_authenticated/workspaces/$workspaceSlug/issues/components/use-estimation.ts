import { useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { useAbility } from "@/contexts/ability-context";
import { graphql } from "@/gql";
import { IssueEstimationType } from "@/gql/graphql";
import { workspaceRequest } from "../../components/workspace-form";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context";

const settingsQuery = graphql(`
  query IssueEstimation {
    currentWorkspace {
      id
      settings {
        issueEstimationType
        issueEstimationExtended
        issueEstimationAllowZero
        defaultIssueEstimate
        issueEstimationScale
      }
    }
  }
`);

const sizes: Record<number, string> = {
  1: "XS",
  2: "S",
  3: "M",
  5: "L",
  8: "XL",
  13: "XXL",
  21: "XXXL",
};

export function useEstimation() {
  const workspace = useSelectedWorkspaceContext();
  const { t } = useTranslation("issue");
  const ability = useAbility();
  const { data, error, refetch } = useQuery(settingsQuery, {
    context: workspaceRequest(workspace.slug),
    skip: !ability.can("read", "Cycle"),
    fetchPolicy: "no-cache",
  });
  const settings =
    data?.currentWorkspace?.id === workspace.id
      ? data.currentWorkspace.settings
      : undefined;
  const enabled = !!settings?.issueEstimationScale.length;
  function label(value: number | null) {
    if (value === null) return t("estimate.empty");
    return settings?.issueEstimationType === IssueEstimationType.T_SHIRT &&
      sizes[value]
      ? sizes[value]
      : t("estimate.points", { count: value });
  }
  return { settings, enabled, label, error, refetch };
}
