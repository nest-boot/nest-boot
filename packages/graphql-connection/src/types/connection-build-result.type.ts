import type { EntityClass, FilterQuery } from "@mikro-orm/core";
import type { BaseEntity } from "@nest-boot/database";
import type { Type } from "@nestjs/common";
import { GraphQLScalarType } from "graphql";
import type { ZodType } from "zod";

import {
  ConnectionArgsInterface,
  CountArgsInterface,
  EdgeInterface,
  OrderFieldType,
  OrderInterface,
} from "../interfaces/index.js";
import type { GeneratedConnection } from "./generated-connection.type.js";

/**
 * The result of building a connection with ConnectionBuilder.
 *
 * Contains all the GraphQL types needed for cursor-based pagination,
 * including dynamic named types based on the entity name.
 * @template Entity - The entity type for the connection
 */
export type ConnectionBuildResult<Entity extends BaseEntity> = {
  /** The generated Connection object type class. */
  Connection: GeneratedConnection<Entity>;
  /** The generated ConnectionArgs input type class. */
  ConnectionArgs: Type<ConnectionArgsInterface<Entity>>;
  /** Search and filter arguments for the count query. */
  CountArgs: Type<CountArgsInterface<Entity>>;
  /** The generated Edge object type class. */
  Edge: Type<EdgeInterface<Entity>>;
  /** GraphQL scalar type for filter queries. */
  Filter: GraphQLScalarType<FilterQuery<Entity>>;
  /** Zod schema for validating filter query input. */
  filterQuerySchema: ZodType<FilterQuery<Entity>>;
  /** The generated Order input type class. */
  Order: Type<OrderInterface<Entity>>;
  /** Optional enum type for order fields. */
  OrderField?: OrderFieldType<Entity>;
} & Record<
  `${EntityClass<Entity>["name"]}Connection`,
  GeneratedConnection<Entity>
> &
  Record<
    `${EntityClass<Entity>["name"]}ConnectionArgs`,
    Type<ConnectionArgsInterface<Entity>>
  > &
  Record<`${EntityClass<Entity>["name"]}Edge`, Type<EdgeInterface<Entity>>> &
  Record<`${EntityClass<Entity>["name"]}Order`, Type<OrderInterface<Entity>>> &
  Record<`${EntityClass<Entity>["name"]}OrderField`, OrderFieldType<Entity>> &
  Record<
    `${EntityClass<Entity>["name"]}Filter`,
    GraphQLScalarType<FilterQuery<Entity>>
  >;
