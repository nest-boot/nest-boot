import { Field, InputType } from "@nest-boot/graphql";
import { GraphQLEnumType, type GraphQLEnumValueConfigMap } from "graphql";
import { humanize, pluralize, underscore } from "inflection";

import { OrderDirection } from "../enums/index.js";
import type { CreateOrderResult } from "../interfaces/create-order-result.interface.js";
import type {
  ConnectionFieldOptions,
  OrderFieldType,
  OrderFieldValue,
  OrderInterface,
} from "../interfaces/index.js";
import { getSortableFields } from "./get-sortable-fields.util.js";

/**
 * Creates GraphQL Order input type and OrderField enum.
 *
 * The Order type allows specifying:
 * - `field`: Which field to order by (from the OrderField enum)
 * - `direction`: ASC or DESC
 *
 * Includes fields marked as `sortable: true`, plus ID by default.
 * Explicitly declaring id with `sortable: false` hides it from public ordering.
 *
 * Used by ConnectionBuilder.build()
 * @template Entity - The entity type being ordered
 * @param entityName - The name to use for the GraphQL types
 * @param fieldOptionsMap - Map of field configurations
 * @returns An object containing the Order class and OrderField enum
 * @internal
 */
export function createOrder<Entity extends object>(
  entityName: string,
  fieldOptionsMap: Map<string, ConnectionFieldOptions<Entity>>,
): CreateOrderResult<Entity> {
  const humanizeEntityName = humanize(underscore(entityName), true);
  const humanizeAndPluralizeEntityName = pluralize(humanizeEntityName);

  const OrderField: Record<string, string> = {};
  const values: GraphQLEnumValueConfigMap = {};
  for (const [field, path] of getSortableFields(fieldOptionsMap)) {
    const key = underscore(field).toUpperCase();
    OrderField[key] = path;
    values[key] = {
      value: path,
      description:
        field === "id" && !fieldOptionsMap.get("id")?.sortable
          ? `Order ${humanizeAndPluralizeEntityName} by unique identifier.`
          : `Order ${humanizeAndPluralizeEntityName} by \`${field}\`.`,
    };
  }

  const orderFieldType = new GraphQLEnumType({
    name: `${entityName}OrderField`,
    description: `Properties by which ${humanizeEntityName} connections can be ordered.`,
    values,
  });

  @InputType(`${entityName}Order`, {
    description: `Ordering options for ${humanizeEntityName} connections.`,
  })
  class Order implements OrderInterface<Entity> {
    @Field(() => orderFieldType, {
      description: `The field to order ${humanizeAndPluralizeEntityName} by.`,
    })
    field!: OrderFieldValue<Entity>;

    @Field(() => OrderDirection, { description: `The ordering direction.` })
    direction!: OrderDirection;
  }

  return { Order, OrderField: OrderField as OrderFieldType<Entity> };
}
