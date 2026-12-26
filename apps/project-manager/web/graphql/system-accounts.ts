import { graphql } from "@/gql";

export const SYSTEM_ACCOUNT_PERMISSIONS = graphql(`
  query systemAccountPermissionChoices {
    systemAccountPermissions {
      permission
      grantable
      default
    }
  }
`);
export const SYSTEM_ACCOUNT_DETAILS = graphql(`
  query managedSystemAccount($id: ID!) {
    systemAccount(id: $id) {
      id
      name
      enabled
      permissions
      createdById
      createdAt
      updatedAt
    }
  }
`);
export const SYSTEM_ACCOUNT_CREATE = graphql(`
  mutation systemAccountCreate($input: SystemAccountCreateInput!) {
    systemAccountCreate(input: $input) {
      id
    }
  }
`);
export const SYSTEM_ACCOUNT_UPDATE = graphql(`
  mutation systemAccountUpdate($id: ID!, $input: SystemAccountUpdateInput!) {
    systemAccountUpdate(id: $id, input: $input) {
      id
    }
  }
`);
export const SYSTEM_ACCOUNT_DELETE = graphql(`
  mutation systemAccountDelete($id: ID!) {
    systemAccountDelete(id: $id) {
      id
    }
  }
`);
export const SYSTEM_API_KEY_CREATE = graphql(`
  mutation systemApiKeyCreate($input: SystemApiKeyCreateInput!) {
    systemApiKeyCreate(input: $input) {
      apiKey
      entity {
        id
      }
    }
  }
`);
export const SYSTEM_API_KEY_DETAILS = graphql(`
  query systemApiKey($id: ID!) {
    systemApiKey(id: $id) {
      id
      name
      systemAccount {
        __typename

        id
        name
      }
      revokedAt
      permissions
      prefix
      start
      createdAt
      updatedAt
      lastUsedAt
      expiresAt
    }
  }
`);
export const SYSTEM_API_KEY_UPDATE = graphql(`
  mutation systemApiKeyUpdate($id: ID!, $input: SystemApiKeyUpdateInput!) {
    systemApiKeyUpdate(id: $id, input: $input) {
      id
    }
  }
`);

export const SYSTEM_API_KEY_PERMISSIONS = graphql(`
  query systemKeyPermissionChoices($systemAccountId: ID, $apiKeyId: ID) {
    systemApiKeyPermissions(
      systemAccountId: $systemAccountId
      apiKeyId: $apiKeyId
    ) {
      permission
      grantable
      default
    }
  }
`);
export const SYSTEM_API_KEY_ACCOUNTS = graphql(`
  query systemKeyAccountChoices($after: String) {
    systemAccounts(first: 100, after: $after, filter: { enabled: true }) {
      edges {
        node {
          id
          name
          apiKeyPermissions {
            permission
            grantable
            default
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

export const SYSTEM_API_KEY_REVOKE = graphql(`
  mutation systemApiKeyRevoke($id: ID!) {
    systemApiKeyRevoke(id: $id) {
      id
      revokedAt
    }
  }
`);
