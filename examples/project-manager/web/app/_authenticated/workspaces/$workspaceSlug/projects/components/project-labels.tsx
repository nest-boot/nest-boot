import { useMutation, useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";

import { graphql } from "@/gql";
import { AssignedLabels } from "../../components/assigned-labels";
import { workspaceRequest } from "../../components/workspace-form";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context";

const assignedLabelsQuery = graphql(`
  query AssignedProjectLabels($projectId: ID!) {
    project(id: $projectId) {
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

export const projectLabelChoicesQuery = graphql(`
  query ProjectLabelChoices($after: String) {
    labels: projectLabels(first: 20, after: $after) {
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

const setLabels = graphql(`
  mutation AssignProjectLabels($input: SetProjectLabelsInput!) {
    setProjectLabels(input: $input) {
      id
      name
      color
    }
  }
`);

export function ProjectLabels({
  projectId,
  editable,
}: {
  projectId: string;
  editable: boolean;
}) {
  const { t } = useTranslation("project");
  const { slug } = useSelectedWorkspaceContext();
  const context = workspaceRequest(slug);
  const { data, loading, error, refetch } = useQuery(assignedLabelsQuery, {
    variables: { projectId },
    context,
    fetchPolicy: "no-cache",
  });
  const [assign] = useMutation(setLabels, { context });
  return (
    <AssignedLabels
      title={t("label_settings.title")}
      choices={projectLabelChoicesQuery}
      labels={data?.project?.labels.edges.map(({ node }) => node)}
      editable={editable}
      loading={loading}
      error={error}
      saveLabels={async (labelIds) => {
        await assign({ variables: { input: { projectId, labelIds } } });
        await refetch();
      }}
    />
  );
}
