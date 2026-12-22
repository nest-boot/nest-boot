import { useQuery } from "@apollo/client/react";
import { useState } from "react";

import { graphql } from "@/gql";
import { workspaceRequest } from "../components/workspace-form";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";

const membersQuery = graphql(`
  query ActiveWorkspaceMembers($after: String, $filter: WorkspaceMemberFilter) {
    selectedWorkspace {
      id
      members(first: 30, after: $after, filter: $filter) {
        edges {
          node {
            id
            name
          }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  }
`);

export function useActiveWorkspaceMembers() {
  const workspace = useSelectedWorkspaceContext();
  const [failed, setFailed] = useState(false);
  const { data, loading, error, fetchMore } = useQuery(membersQuery, {
    variables: { filter: { type: { $eq: "USER" }, status: { $eq: "ACTIVE" } } },
    context: workspaceRequest(workspace.slug),
    fetchPolicy: "no-cache",
  });
  const page = data?.selectedWorkspace?.members;
  const next = page?.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
  async function loadMore(after: string) {
    setFailed(false);
    try {
      await fetchMore({
        variables: { after },
        updateQuery: (previous, { fetchMoreResult }) => {
          const next = fetchMoreResult.selectedWorkspace;
          if (!next) return previous;
          return {
            selectedWorkspace: {
              ...next,
              members: {
                ...next.members,
                edges: [
                  ...(previous.selectedWorkspace?.members.edges ?? []),
                  ...next.members.edges,
                ],
              },
            },
          };
        },
      });
    } catch {
      setFailed(true);
    }
  }

  return {
    members: page?.edges.map(({ node }) => node) ?? [],
    loading,
    failed: failed || Boolean(error),
    loadMore: next ? () => loadMore(next) : null,
  };
}
