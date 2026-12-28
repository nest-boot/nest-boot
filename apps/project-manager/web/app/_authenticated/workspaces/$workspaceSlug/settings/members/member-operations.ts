import { graphql } from "@/gql/index.js";

export const GET_WORKSPACE_MEMBERS_FROM_WORKSPACE_MEMBERS_ROUTE = graphql(`
  query getWorkspaceMembersFromWorkspaceMembersRoute(
    $after: String
    $before: String
    $first: Int
    $last: Int
    $filter: WorkspaceMemberFilter
    $orderBy: WorkspaceMemberOrder
    $query: String
    $invitationFirst: Int
    $invitationLast: Int
    $invitationAfter: String
    $invitationBefore: String
    $invitationFilter: WorkspaceInvitationFilter
    $includeWorkspaceInvitations: Boolean! = false
  ) {
    selectedWorkspace {
      members(
        after: $after
        before: $before
        first: $first
        last: $last
        orderBy: $orderBy
        filter: $filter
        query: $query
      ) {
        edges {
          node {
            workspaceId
            id
            roles
            status
            type
            createdAt
            name
            email
          }
        }
        pageInfo {
          endCursor
          hasNextPage
          hasPreviousPage
          startCursor
        }
      }
    }
    selectedWorkspace {
      invitations(
        first: $invitationFirst
        last: $invitationLast
        after: $invitationAfter
        before: $invitationBefore
        filter: $invitationFilter
        orderBy: { field: CREATED_AT, direction: DESC }
      ) @include(if: $includeWorkspaceInvitations) {
        edges {
          node {
            workspaceId
            id
            email
            roles
            status
            expiresAt
          }
        }
        pageInfo {
          endCursor
          startCursor
          hasNextPage
          hasPreviousPage
        }
      }
    }
  }
`);

export const WORKSPACE_INVITATION_CANCEL_FROM_WORKSPACE_MEMBERS_ROUTE = graphql(
  `
    mutation workspaceInvitationCancelFromWorkspaceMembersRoute($id: ID!) {
      workspaceInvitationCancel(id: $id) {
        id
      }
    }
  `,
);
