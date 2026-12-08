import { Field, InputType, registerEnumType } from "@nest-boot/graphql";
import { humanize, pluralize, underscore } from "inflection";

import { OrderDirection } from "../enums/index.js";
import type { CreateOrderResult } from "../interfaces/create-order-result.interface.js";
import type {
  ConnectionFieldOptions,
  OrderFieldType,
  OrderFieldValue,
  OrderInterface,
  SortableFieldOptions,
} from "../interfaces/index.js";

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

  const sortableFields = [...fieldOptionsMap.values()].filter(
    (field) => (field as SortableFieldOptions)?.sortable,
  );

  const OrderField = sortableFields.reduce<OrderFieldType<Entity>>(
    (result, fieldOptions) => {
      return {
        ...result,
        [underscore(fieldOptions.field).toUpperCase()]:
          (fieldOptions as { replacement?: string }).replacement ??
          fieldOptions.field,
      };
    },
    (fieldOptionsMap.get("id")?.sortable === false
      ? {}
      : { ID: "id" }) as OrderFieldType<Entity>,
  );

  const valuesMap: Record<string, { description: string }> =
    fieldOptionsMap.get("id")?.sortable === false
      ? {}
      : {
          ID: {
            description: `Order ${humanizeAndPluralizeEntityName} by unique identifier.`,
          },
        };
  for (const fieldOptions of sortableFields) {
    const key = underscore(fieldOptions.field).toUpperCase();
    valuesMap[key] = {
      description: `Order ${humanizeAndPluralizeEntityName} by \`${fieldOptions.field}\`.`,
    };
  }

  registerEnumType(OrderField as Record<string, string>, {
    name: `${entityName}OrderField`,
    description: `Properties by which ${humanizeEntityName} connections can be ordered.`,
    valuesMap,
  });

  @InputType(`${entityName}Order`, {
    description: `Ordering options for ${humanizeEntityName} connections.`,
  })
  class Order implements OrderInterface<Entity> {
    @Field(() => OrderField as object, {
      description: `The field to order ${humanizeAndPluralizeEntityName} by.`,
    })
    field!: OrderFieldValue<Entity>;

    @Field(() => OrderDirection, { description: `The ordering direction.` })
    direction!: OrderDirection;
  }

  return { Order, OrderField };
}
