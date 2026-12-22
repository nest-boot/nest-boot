import { graphql } from "@/gql";

export const USER_API_KEY_REVOKE = graphql(`
  mutation userApiKeyRevoke($id: ID!) {
    userApiKeyRevoke(id: $id) {
      id
      revokedAt
    }
  }
`);
