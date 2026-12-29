import { skipToken, useQuery } from "@apollo/client/react";
import { useState } from "react";

import { useAbility } from "@/contexts/ability-context.js";
import { graphql } from "@/gql/index.js";
import { workspaceRequest } from "../components/workspace-form.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context.js";

const membersQuery = graphql(`
  query ActiveWorkspaceMembers(
    $after: String
    $query: String
    $filter: WorkspaceMemberFilter
    $withImages: Boolean!
  ) {
    selectedWorkspace {
      id
      members(first: 30, after: $after, query: $query, filter: $filter) {
        edges {
          node {
            id
            name
            user @include(if: $withImages) {
              id
              image
            }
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

const memberQuery = graphql(`
  query WorkspaceMemberAvatar($id: ID!) {
    workspaceMember(id: $id) {
      id
      user {
        id
        image
      }
    }
  }
`);

export function useWorkspaceMemberAvatar(id?: string) {
  const ability = useAbility();
  const workspace = useSelectedWorkspaceContext();
  const allowed =
    ability.can("read", "User") && ability.can("read", "WorkspaceMember");
  const { data } = useQuery(
    memberQuery,
    id && allowed
      ? {
          variables: { id },
          context: workspaceRequest(workspace.slug),
          fetchPolicy: "no-cache",
        }
      : skipToken,
  );
  const member = data?.workspaceMember;
  return allowed && member && member.id === id ? member.user : undefined;
}

export function useActiveWorkspaceMembers(query = "") {
  const ability = useAbility();
  const workspace = useSelectedWorkspaceContext();
  const [failed, setFailed] = useState(false);
  const { data, loading, error, fetchMore } = useQuery(membersQuery, {
    variables: {
      query: query || undefined,
      withImages: ability.can("read", "User"),
      filter: { type: { $eq: "USER" }, status: { $eq: "ACTIVE" } },
    },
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
