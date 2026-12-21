import type { ConnectionResult } from "@nest-boot/graphql-connection";
import type { Type } from "@nestjs/common";

import { authorize } from "../../common/utils/authorize.util.js";
import type { ApiKey } from "../entities/api-key.entity.js";
import type { ApiKeyMetadata } from "../types/api-key-metadata.type.js";
import type { ApiKeyRecord } from "../types/api-key-record.type.js";
import { getApiKeyEntity } from "./get-api-key-entity.util.js";
import { toApiKeyRecord } from "./to-api-key-record.util.js";

/**
 * Rejects the entire page if a node is unreadable, preserving cursor semantics.
 * @template Key - Expected entity subtype for this connection.
 * @param page - Query results scoped by the calling service.
 * @param entity - Concrete credential class for this scope.
 * @returns The same page of authorized metadata without persistence fields.
 * @throws {Error} If the query returned a different credential subtype.
 */
export function authorizeApiKeyConnection<Key extends ApiKey>(
  page: ConnectionResult<ApiKeyMetadata>,
  entity: Type<Key>,
): ConnectionResult<ApiKeyRecord<Key>> {
  return {
    ...page,
    edges: page.edges.map((edge) => {
      if (
        !(edge.node instanceof entity) ||
        getApiKeyEntity(edge.node.kind) !== entity
      ) {
        throw new Error("Unexpected API key subtype");
      }
      authorize("read", edge.node);
      return { ...edge, node: toApiKeyRecord(edge.node) };
    }),
  };
}
