import { useQuery } from "@apollo/client/react";

import { useAbility } from "@/contexts/ability-context";
import { graphql } from "@/gql";

import { workspaceRequest } from "../../components/workspace-form";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context";
import { useProjectStatusNames } from "./project-status-label";

const projectStatusesQuery = graphql(`
  query WorkspaceProjectStatusOptions($includeArchived: Boolean!) {
    selectedWorkspace {
      id
      projectStatuses(first: 50, includeArchived: $includeArchived) {
        edges {
          node {
            id
            name
            type
          }
        }
      }
    }
  }
`);

export function useProjectStatusOptions(includeArchived = false) {
  const { slug } = useSelectedWorkspaceContext();
  const { statusName } = useProjectStatusNames();
  const canRead = useAbility().can("read", "ProjectStatus");
  const { data, error, loading } = useQuery(projectStatusesQuery, {
    variables: { includeArchived },
    context: workspaceRequest(slug),
    fetchPolicy: "no-cache",
    skip: !canRead,
  });
  const statuses = data?.selectedWorkspace?.projectStatuses.edges ?? [];
  return {
    error,
    loading,
    options: statuses.map(({ node }) => ({
      value: node.id,
      label: statusName(node),
    })),
  };
}
