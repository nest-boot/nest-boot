import { graphql } from "@/gql";
import type { GetUserFromUserRouteQuery } from "@/gql/graphql";

export const GET_ADMIN_USER_NEIGHBORS = graphql(`
  query getAdminUserNeighbors(
    $cursor: String!
    $query: String
    $filter: UserFilter
    $orderBy: UserOrder
  ) {
    previous: users(
      last: 1
      before: $cursor
      query: $query
      filter: $filter
      orderBy: $orderBy
    ) {
      edges {
        cursor
        node {
          id
        }
      }
    }
    next: users(
      first: 1
      after: $cursor
      query: $query
      filter: $filter
      orderBy: $orderBy
    ) {
      edges {
        cursor
        node {
          id
        }
      }
    }
  }
`);

export const GET_USER_FROM_USER_ROUTE = graphql(`
  query getUserFromUserRoute(
    $id: ID!
    $sessionsAfter: String
    $includeSessions: Boolean! = false
    $includeRoles: Boolean! = false
    $includePermissions: Boolean! = false
  ) {
    user(id: $id) {
      id
      name
      email
      emailVerified
      image
      roles
      permissions
      banned
      banReason
      banExpiresAt
      createdAt
      updatedAt
      sessions(
        first: 20
        after: $sessionsAfter
        orderBy: { field: CREATED_AT, direction: DESC }
      ) @include(if: $includeSessions) {
        pageInfo {
          hasNextPage
          endCursor
        }
        edges {
          node {
            id
            expiresAt
            ipAddress
            userAgent
            createdAt
          }
        }
      }
    }
    userRoles @include(if: $includeRoles) {
      role
      grantable
    }
    userPermissions @include(if: $includePermissions) {
      permission
      grantable
    }
  }
`);

export interface UserFormProps {
  user: NonNullable<GetUserFromUserRouteQuery["user"]>;
  run: (
    operation: () => Promise<unknown>,
    message: string,
  ) => Promise<string | undefined>;
}

export const USER_BAN_FROM_USER_ROUTE = graphql(`
  mutation userBanFromUserRoute($id: ID!, $input: UserBanInput) {
    userBan(id: $id, input: $input) {
      id
    }
  }
`);

export const USER_UNBAN_FROM_USER_ROUTE = graphql(`
  mutation userUnbanFromUserRoute($id: ID!) {
    userUnban(id: $id) {
      id
    }
  }
`);

export const SESSION_REVOKE_FROM_USER_ROUTE = graphql(`
  mutation sessionRevokeFromUserRoute($userId: ID!, $id: ID!) {
    sessionRevoke(userId: $userId, id: $id)
  }
`);

export const USER_SESSIONS_REVOKE_FROM_USER_ROUTE = graphql(`
  mutation userSessionsRevokeFromUserRoute($userId: ID!) {
    userSessionsRevoke(userId: $userId)
  }
`);

export const USER_DELETE_FROM_USER_ROUTE = graphql(`
  mutation userDeleteFromUserRoute($id: ID!) {
    userDelete(id: $id) {
      id
    }
  }
`);

export const USER_IMPERSONATION_START_FROM_USER_ROUTE = graphql(`
  mutation userImpersonationStartFromUserRoute($id: ID!) {
    userImpersonationStart(id: $id) {
      id
    }
  }
`);
