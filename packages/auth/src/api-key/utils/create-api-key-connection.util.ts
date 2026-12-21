import { Field, ObjectType } from "@nest-boot/graphql";
import {
  type ConnectionFieldOptions,
  createConnection,
  createConnectionArgs,
  createFilter,
  createOrder,
  type EdgeInterface,
} from "@nest-boot/graphql-connection";
import type { Type } from "@nestjs/common";

import type { ApiKey } from "../entities/api-key.entity.js";

/**
 * Queries a concrete STI subtype as its GraphQL node type.
 * @param entity - Subtype that scopes the entire connection, including counts.
 * @param actorScope - Audit actor target used by this credential scope.
 * @returns Scoped connection and pagination arguments backed by the API-key table.
 * @internal
 */
export function createApiKeyConnection(
  entity: Type<ApiKey>,
  actorScope: "user" | "workspace_member" = "user",
) {
  const createdByTarget =
    actorScope === "workspace_member"
      ? "createdByWorkspaceMember"
      : "createdByUser";
  const lastModifiedByTarget =
    actorScope === "workspace_member"
      ? "lastModifiedByWorkspaceMember"
      : "lastModifiedByUser";
  const revokedByTarget =
    actorScope === "workspace_member"
      ? "revokedByWorkspaceMember"
      : "revokedByUser";
  const fields = new Map<string, ConnectionFieldOptions<ApiKey>>([
    [
      "name",
      {
        field: "name",
        type: "string",
        searchable: true,
        filterable: true,
        fulltext: "searchableName",
      },
    ],
    ["prefix", { field: "prefix", type: "string", filterable: true }],
    [
      "created_by_id",
      {
        field: "created_by_id",
        replacement: createdByTarget,
        type: "string",
        filterable: true,
      },
    ],
    [
      "last_modified_by_id",
      {
        field: "last_modified_by_id",
        replacement: lastModifiedByTarget,
        type: "string",
        filterable: true,
      },
    ],
    [
      "revoked_by_id",
      {
        field: "revoked_by_id",
        replacement: revokedByTarget,
        type: "string",
        filterable: true,
      },
    ],
    [
      "revoked_at",
      {
        field: "revoked_at",
        replacement: "revokedAt",
        type: "date",
        filterable: true,
        sortable: true,
      },
    ],
    [
      "last_modified_at",
      {
        field: "last_modified_at",
        replacement: "lastModifiedAt",
        type: "date",
        filterable: true,
        sortable: true,
      },
    ],
    [
      "last_used_at",
      {
        field: "last_used_at",
        replacement: "lastUsedAt",
        type: "date",
        filterable: true,
        sortable: true,
      },
    ],
    [
      "created_at",
      {
        field: "created_at",
        replacement: "createdAt",
        type: "date",
        filterable: true,
        sortable: true,
      },
    ],
  ]);
  @ObjectType(`${entity.name}Edge`, {
    cost: 1,
    isAbstract: true,
    description: `An auto-generated type which holds one ${entity.name} and a cursor during pagination.`,
  })
  class Edge implements EdgeInterface<ApiKey> {
    @Field(() => entity, {
      cost: 0,
      description: `The item at the end of ${entity.name}Edge.`,
    })
    node!: ApiKey;

    @Field(() => String, {
      cost: 0,
      description: "A cursor for use in pagination.",
    })
    cursor!: string;
  }
  const { Order } = createOrder(entity.name, fields);
  const { Filter, filterQuerySchema } = createFilter(entity.name, fields, {
    maxDepth: 5,
    maxConditions: 20,
    maxOrBranches: 5,
    maxArrayLength: 100,
  });
  const Connection = createConnection(
    entity,
    entity.name,
    Edge,
    fields,
    filterQuerySchema,
  );
  const ConnectionArgs = createConnectionArgs(
    entity.name,
    fields,
    Order,
    Filter,
  );
  return { Connection, ConnectionArgs };
}
