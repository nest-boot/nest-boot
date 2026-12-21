import type { ConnectionResult } from "@nest-boot/graphql-connection";

import { authorize } from "../../common/utils/authorize.util.js";
import type { ApiKey } from "../entities/api-key.entity.js";
import type { ApiKeyMetadata } from "../types/api-key-metadata.type.js";
import type { ApiKeyRecord } from "../types/api-key-record.type.js";
import { toApiKeyRecord } from "./to-api-key-record.util.js";

/**
 * Rejects the entire page if a node is unreadable, preserving cursor semantics.
 * @template Kind - Expected discriminator for this connection.
 * @param page - Query results scoped by the calling service.
 * @param kind - Credential kind for this scope.
 * @returns The same page of authorized metadata without persistence fields.
 * @throws {Error} If the query returned a different credential subtype.
 */
export function authorizeApiKeyConnection<Kind extends ApiKey["kind"]>(
  page: ConnectionResult<ApiKeyMetadata>,
  kind: Kind,
): ConnectionResult<ApiKeyRecord<{ kind: Kind }>> {
  return {
    ...page,
    edges: page.edges.map((edge) => {
      if (edge.node.kind !== kind) {
        throw new Error("Unexpected API key subtype");
      }
      authorize("read", edge.node);
      const node = toApiKeyRecord(edge.node) as ApiKeyRecord<{ kind: Kind }>;
      return { ...edge, node };
    }),
  };
}
