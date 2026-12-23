import { ConnectionBuilder } from "@nest-boot/graphql-connection";
import type { Type } from "@nestjs/common";

import type { ApiKey } from "../entities/api-key.entity.js";
import { WorkspaceApiKey } from "../entities/workspace-api-key.entity.js";

/**
 * Builds pagination and audit filters for one credential subtype.
 * @param entity - Concrete STI class used for the query and GraphQL nodes.
 * @returns The connection definition for this subtype.
 * @internal
 */
export function createApiKeyConnection(entity: Type<ApiKey>) {
  const actor = entity === WorkspaceApiKey ? "WorkspaceMember" : "User";
  return new ConnectionBuilder<ApiKey>(entity, { abstractEdge: true })
    .addField({
      field: "name",
      type: "string",
      searchable: true,
      filterable: true,
      fulltext: "searchableName",
    })
    .addField({ field: "prefix", type: "string", filterable: true })
    .addField({
      field: "created_by_id",
      replacement: `createdBy${actor}`,
      type: "string",
      filterable: true,
    })
    .addField({
      field: "last_modified_by_id",
      replacement: `lastModifiedBy${actor}`,
      type: "string",
      filterable: true,
    })
    .addField({
      field: "revoked_by_id",
      replacement: `revokedBy${actor}`,
      type: "string",
      filterable: true,
    })
    .addField({
      field: "revoked_at",
      replacement: "revokedAt",
      type: "datetime",
      filterable: true,
      sortable: true,
    })
    .addField({
      field: "last_modified_at",
      replacement: "lastModifiedAt",
      type: "datetime",
      filterable: true,
      sortable: true,
    })
    .addField({
      field: "last_used_at",
      replacement: "lastUsedAt",
      type: "datetime",
      filterable: true,
      sortable: true,
    })
    .addField({
      field: "created_at",
      replacement: "createdAt",
      type: "datetime",
      filterable: true,
      sortable: true,
    })
    .build();
}
