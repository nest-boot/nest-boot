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

import { File } from "../entities/file.entity.js";
import type { FileObject } from "../objects/file.object.js";

/**
 * Creates a GraphQL connection backed by the shared File entity for a scoped view DTO.
 * @param view - Public GraphQL object type for this file ownership scope.
 * @returns Scoped connection and pagination arguments.
 */
export function createFileConnection<TView extends FileObject>(
  view: Type<TView>,
) {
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

  @ObjectType(`${view.name}Edge`, {
    isAbstract: true,
    description: `An auto-generated type which holds one ${view.name} and a cursor during pagination.`,
  })
  class Edge implements EdgeInterface<File> {
    // eslint-disable-next-line nest-boot/graphql-field-config-from-types -- Scoped file services project File rows to this view before serialization.
    @Field(() => view, {
      complexity: 0,
      description: `The item at the end of ${view.name}Edge.`,
    })
    node!: File;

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
  const Connection = createConnection(
    File,
    view.name,
    Edge,
    fields,
    filterQuerySchema,
    view,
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
