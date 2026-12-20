import type { EntityClass } from "@mikro-orm/core";
import { Field, ObjectType } from "@nest-boot/graphql";
import type { Type } from "@nestjs/common";

import { EdgeInterface } from "../interfaces/index.js";

/**
 * Creates a GraphQL Edge type for a connection.
 *
 * An Edge type contains:
 * - `node`: The actual entity item
 * - `cursor`: A string cursor for pagination
 *
 * Used by ConnectionBuilder.build()
 * @template Entity - The entity type for the edge
 * @param entityClass - The MikroORM entity class (used as the node type)
 * @param entityName - The name to use for the GraphQL type
 * @param isAbstract - Include the edge in the schema only when reachable.
 * @returns A class implementing EdgeInterface
 * @internal
 */
export function createEdge<Entity extends object>(
  entityClass: EntityClass<Entity>,
  entityName: string,
  isAbstract = false,
): Type<EdgeInterface<Entity>> {
  @ObjectType(`${entityName}Edge`, {
    isAbstract,
    cost: 1,
    description: `An auto-generated type which holds one ${entityName} and a cursor during pagination.`,
  })
  class Edge implements EdgeInterface<Entity> {
    @Field(() => entityClass, {
      cost: 0,
      description: `The item at the end of ${entityName}Edge.`,
    })
    node!: Entity;

    @Field(() => String, {
      cost: 0,
      description: `A cursor for use in pagination.`,
    })
    cursor!: string;
  }

  return Edge;
}
