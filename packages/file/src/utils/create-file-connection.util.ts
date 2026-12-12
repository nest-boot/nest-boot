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

import type { File } from "../entities/file.entity.js";

/**
 * Creates a GraphQL connection for a concrete file entity.
 * @template TFile - File subtype exposed by the connection.
 * @param entity - Concrete file entity and GraphQL object type.
 * @returns Scoped connection and pagination arguments.
 */
export function createFileConnection<TFile extends File>(entity: Type<TFile>) {
  const fields = new Map<string, ConnectionFieldOptions<File>>([
    [
      "filename",
      {
        field: "filename",
        type: "string",
        sortable: true,
        filterable: true,
      },
    ],
    [
      "mime_type",
      {
        field: "mime_type",
        replacement: "mimeType",
        type: "string",
        filterable: true,
      },
    ],
    [
      "created_at",
      {
        field: "created_at",
        replacement: "createdAt",
        type: "date",
        sortable: true,
        filterable: true,
      },
    ],
  ]);

  @ObjectType(`${entity.name}Edge`, {
    isAbstract: true,
    description: `An auto-generated type which holds one ${entity.name} and a cursor during pagination.`,
  })
  class Edge implements EdgeInterface<TFile> {
    @Field(() => entity, {
      complexity: 0,
      description: `The item at the end of ${entity.name}Edge.`,
    })
    node!: TFile;

    @Field(() => String, {
      complexity: 0,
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
  const CountArgs = createCountArgs(entity.name, fields, Filter, Connection);
  const ConnectionArgs = createConnectionArgs(
    entity.name,
    fields,
    Order,
    Filter,
    CountArgs,
  );
  return { Connection, ConnectionArgs };
}
