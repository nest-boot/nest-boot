import { graphql } from "@/gql";

export const WORKSPACE_API_KEY_UPDATE = graphql(`
  mutation workspaceApiKeyUpdate(
    $id: ID!
    $input: WorkspaceApiKeyUpdateInput!
  ) {
    workspaceApiKeyUpdate(id: $id, input: $input) {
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
