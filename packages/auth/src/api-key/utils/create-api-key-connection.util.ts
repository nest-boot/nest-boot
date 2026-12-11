import { Field, ObjectType } from "@nest-boot/graphql";
import {
  type ConnectionFieldOptions,
  createConnection,
  createConnectionArgs,
  createCountArgs,
  createFilter,
  createOrder,
  type EdgeInterface,
} from "@nest-boot/graphql-connection";
import type { Type } from "@nestjs/common";

import type { ApiKeyObject } from "../dtos/api-key.object.js";
import { ApiKey } from "../entities/api-key.entity.js";

/**
 * Keeps GraphQL node types separate while querying the shared persistence entity.
 * Scoped services always add an owner discriminator and authorization conditions.
 * @param view - GraphQL credential type for this connection.
 * @param actorScope - Audit actor target used by this credential scope.
 * @returns Scoped connection and pagination arguments backed by the API-key table.
 * @internal
 */
export function createApiKeyConnection<Key extends ApiKeyObject>(
  view: Type<Key>,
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
  @ObjectType(`${view.name}Edge`, {
    isAbstract: true,
    description: `An auto-generated type which holds one ${view.name} and a cursor during pagination.`,
  })
  class Edge implements EdgeInterface<ApiKey> {
    // eslint-disable-next-line nest-boot/graphql-field-config-from-types -- Services project persistence rows to this DTO before GraphQL serialization.
    @Field(() => view, {
      complexity: 0,
      description: `The item at the end of ${view.name}Edge.`,
    })
    node!: ApiKey;

    @Field(() => String, {
      complexity: 0,
      description: "A cursor for use in pagination.",
    })
    cursor!: string;
  }
  const { Order } = createOrder(view.name, fields);
  const { Filter, filterQuerySchema } = createFilter(view.name, fields, {
    maxDepth: 5,
    maxConditions: 20,
    maxOrBranches: 5,
    maxArrayLength: 100,
  });
  // Only this boundary projects shared persistence to the service-checked public view.
  const Connection = createConnection(
    ApiKey,
    view.name,
    Edge,
    fields,
    filterQuerySchema,
  );
  const CountArgs = createCountArgs(view.name, fields, Filter, Connection);
  const ConnectionArgs = createConnectionArgs(
    view.name,
    fields,
    Order,
    Filter,
    CountArgs,
  );
  return { Connection, ConnectionArgs };
}
