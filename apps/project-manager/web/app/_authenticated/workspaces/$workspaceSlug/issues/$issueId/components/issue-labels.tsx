import { useMutation, useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";

import { graphql } from "@/gql";
import { AssignedLabels } from "../../../components/assigned-labels";
import { workspaceRequest } from "../../../components/workspace-form";
import { useSelectedWorkspaceContext } from "../../../contexts/selected-workspace-context";

export const assignedLabelsQuery = graphql(`
  query AssignedIssueLabels($issueId: ID!) {
    issue(id: $issueId) {
      id
      labels(first: 100) {
        edges {
          node {
            id
            name
            color
            isGroup
            retiredAt
            groupType
            parent {
              id
              name
              groupType
            }
          }
        }
      }
    }
  }
`);

const issueLabelChoicesQuery = graphql(`
  query IssueLabelChoices($after: String) {
    labels: issueLabels(first: 20, after: $after) {
      edges {
        node {
          id
          name
          color
          isGroup
          retiredAt
          groupType
          parent {
            id
            name
            groupType
          }
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`);

const issueLabelsAssignMutation = graphql(`
  mutation IssueLabelsAssign($id: ID!, $input: IssueUpdateInput!) {
    issueUpdate(id: $id, input: $input) {
      id
    }
  }
`);

const createLabel = graphql(`
  mutation QuickIssueLabelCreate($input: IssueLabelCreateInput!) {
    label: issueLabelCreate(input: $input) {
      id
      name
      color
      isGroup
      groupType
      retiredAt
      parent {
        id
        name
        groupType
      }
    }
  }
`);
export function IssueLabels({
  issueId,
  editable,
  onChanged,
}: {
  issueId: string;
  editable: boolean;
  onChanged: () => Promise<void>;
}) {
  const { t } = useTranslation("issue");
  const { slug } = useSelectedWorkspaceContext();
  const context = workspaceRequest(slug);
  const { data, loading, error, refetch } = useQuery(assignedLabelsQuery, {
    variables: { issueId },
    context,
    fetchPolicy: "no-cache",
  });
  const [issueLabelsAssign] = useMutation(issueLabelsAssignMutation, {
    context,
  });
  return (
    <AssignedLabels
      subject="IssueLabel"
      create={createLabel}
      title={t("label_settings.title")}
      choices={issueLabelChoicesQuery}
      labels={data?.issue.labels.edges.map(({ node }) => node)}
      editable={editable}
      loading={loading}
      error={error}
      saveLabels={async (input) => {
        await issueLabelsAssign({ variables: { id: issueId, input } });
        await refreshAfterMutation(() => Promise.all([refetch(), onChanged()]));
      }}
    />
  );
}
