import { useMutation, useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";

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

export const projectLabelChoicesQuery = graphql(`
  query ProjectLabelChoices($after: String) {
    labels: projectLabels(first: 20, after: $after) {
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

const projectLabelsAssignMutation = graphql(`
  mutation ProjectLabelsAssign($id: ID!, $input: ProjectUpdateInput!) {
    projectUpdate(id: $id, input: $input) {
      id
    }
  }
`);

const createLabel = graphql(`
  mutation QuickProjectLabelCreate($input: ProjectLabelCreateInput!) {
    label: projectLabelCreate(input: $input) {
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
  const [projectLabelsAssign] = useMutation(projectLabelsAssignMutation, {
    context,
  });
  return (
    <AssignedLabels
      subject="ProjectLabel"
      create={createLabel}
      title={t("label_settings.title")}
      choices={projectLabelChoicesQuery}
      labels={data?.project?.labels.edges.map(({ node }) => node)}
      editable={editable}
      loading={loading}
      error={error}
      saveLabels={async (input) => {
        await projectLabelsAssign({ variables: { id: projectId, input } });
        await refreshAfterMutation(refetch);
      }}
    />
  );
}
