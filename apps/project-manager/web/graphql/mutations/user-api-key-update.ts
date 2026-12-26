import { graphql } from "@/gql";

export const USER_API_KEY_UPDATE = graphql(`
  mutation userApiKeyUpdate($id: ID!, $input: UserApiKeyUpdateInput!) {
    userApiKeyUpdate(id: $id, input: $input) {
      id
      name
      start
      prefix
      revokedAt
      permissions
      createdAt
      lastUsedAt
      expiresAt
    }
  }
`);
