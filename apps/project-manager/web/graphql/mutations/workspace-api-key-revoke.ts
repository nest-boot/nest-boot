import { graphql } from "@/gql";

export const WORKSPACE_API_KEY_REVOKE = graphql(`
  mutation workspaceApiKeyRevoke($id: ID!) {
    workspaceApiKeyRevoke(id: $id) {
      id
      revokedAt
    }
  }
`);
