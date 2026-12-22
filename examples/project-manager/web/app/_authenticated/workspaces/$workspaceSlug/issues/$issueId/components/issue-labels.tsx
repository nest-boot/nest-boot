import { useMutation, useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";

import { graphql } from "@/gql";
import { AssignedLabels } from "../../../components/assigned-labels";
import { workspaceRequest } from "../../../components/workspace-form";
import { useSelectedWorkspaceContext } from "../../../contexts/selected-workspace-context";

const assignedLabelsQuery = graphql(`
  query AssignedIssueLabels($issueId: ID!) {
    issue(id: $issueId) {
      id
      labels(first: 100) {
        edges {
          node {
            id
            name
            color
          }
        }
      }
    }
  }
`);

const labelChoicesQuery = graphql(`
  query IssueLabelChoices($after: String) {
    labels(first: 20, after: $after) {
      edges {
        node {
          id
          name
          color
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`);

const updateLabels = graphql(`
  mutation AssignIssueLabels($id: ID!, $input: UpdateIssueInput!) {
    updateIssue(id: $id, input: $input) {
      id
    }
  }
`);

export function IssueLabels({
  issueId,
  editable,
}: {
  issueId: string;
  editable: boolean;
}) {
  const { t } = useTranslation("label");
  const { slug } = useSelectedWorkspaceContext();
  const context = workspaceRequest(slug);
  const { data, loading, error, refetch } = useQuery(assignedLabelsQuery, {
    variables: { issueId },
    context,
    fetchPolicy: "no-cache",
  });
  const [assign] = useMutation(updateLabels, { context });
  return (
    <AssignedLabels
      title={t("title")}
      choices={labelChoicesQuery}
      labels={data?.issue.labels.edges.map(({ node }) => node)}
      editable={editable}
      loading={loading}
      error={error}
      saveLabels={async (input) => {
        await assign({ variables: { id: issueId, input } });
        await refetch();
      }}
    />
  );
}
