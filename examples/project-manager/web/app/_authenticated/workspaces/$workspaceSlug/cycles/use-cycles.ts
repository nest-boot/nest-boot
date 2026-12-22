import { useQuery } from "@apollo/client/react";
import { graphql } from "@/gql";
import { workspaceRequest } from "../components/workspace-form";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";

const cyclesQuery = graphql(`
  query WorkspaceCycles($after: String) {
    cycles(first: 20, after: $after) {
      edges {
        node {
          id
          number
          startDate
          endDate
          closedAt
        }
      }
      pageInfo {
        endCursor
        hasNextPage
      }
    }
  }
`);

export function useCycles(after?: string | null) {
  const workspace = useSelectedWorkspaceContext();
  return useQuery(cyclesQuery, {
    context: workspaceRequest(workspace.slug),
    variables: { after },
    fetchPolicy: "no-cache",
  });
}
