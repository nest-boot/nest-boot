import { useQuery } from "@apollo/client/react";

import { useAbility } from "@/contexts/ability-context.js";
import { graphql } from "@/gql/index.js";

import { workspaceRequest } from "../../components/workspace-form.js";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context.js";
import { useProjectStatusNames } from "./project-status-label.js";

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
            color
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
  const options = statuses.map(({ node }) => ({
    value: node.id,
    label: statusName(node),
    type: node.type,
    color: node.color,
  }));
  return {
    error,
    loading,
    options,
    defaultStatus:
      options[statuses.findIndex(({ node }) => node.type === "BACKLOG")],
  };
}
