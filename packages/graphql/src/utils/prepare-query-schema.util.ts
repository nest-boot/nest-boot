import { MapperKind, mapSchema } from "@graphql-tools/utils";
import {
  defaultFieldResolver,
  type GraphQLFieldConfig,
  type GraphQLSchema,
} from "graphql";

import {
  FIELD_COST_RESERVATION_HANDLERS,
  PREPARED_ARGS_EXTENSION,
  SUBSCRIPTION_COST_HANDLERS,
} from "../graphql.constants.js";
import type { GraphQLExceptionFilter } from "../graphql.exception-filter.js";
import type { FieldArgsTransform } from "../types/field-args-transform.type.js";
import type { SubscriptionFieldReservation } from "../types/subscription-field-reservation.type.js";

/**
 * Applies event cost checks and argument preparation before executing resolvers.
 * @param schema - Executable schema after application transforms.
 * @param exceptionFilter - Maps argument preparation errors to GraphQL errors.
 * @returns The executable schema with argument preparation.
 */
export function prepareQuerySchema(
  schema: GraphQLSchema,
  exceptionFilter: GraphQLExceptionFilter,
): GraphQLSchema {
  // graphql-js creates a fresh set of coerced variables per event, shared by its fields.
  const eventReservations = new WeakMap<object, SubscriptionFieldReservation>();

  /**
   * Composes argument preparation around the final resolver for a single field.
   * @param field - Field configuration from the active schema.
   * @param subscriptionRoot - Whether this field resolves subscription events.
   * @returns The field with event and argument handling applied where needed.
   */
  function prepareField(
    field: GraphQLFieldConfig<unknown, unknown>,
    subscriptionRoot = false,
  ): GraphQLFieldConfig<unknown, unknown> {
    const resolve = field.resolve ?? defaultFieldResolver;
    const prepare = field.extensions?.[PREPARED_ARGS_EXTENSION] as
      | FieldArgsTransform
      | undefined;
    if (!prepare && !subscriptionRoot) {
      return field;
    }
    return {
      ...field,
      async resolve(source, args, context, info) {
        let expanded: Record<string, unknown> = args;
        try {
          if (subscriptionRoot && !info.path.prev) {
            const reserveEvent = SUBSCRIPTION_COST_HANDLERS.get(
              context as object,
            );
            if (reserveEvent) {
              eventReservations.set(info.variableValues, await reserveEvent());
            }
          }
          if (prepare) {
            expanded = await prepare(args, info, field);
          }
          if (expanded !== args) {
            const reserveField = eventReservations.get(info.variableValues);
            if (reserveField) {
              await reserveField(info, args, expanded);
            } else {
              await FIELD_COST_RESERVATION_HANDLERS.get(info)?.(expanded);
            }
          }
        } catch (error) {
          throw exceptionFilter.transform(error as Error);
        }
        return resolve(source, expanded, context, info);
      },
    };
  }
  return mapSchema(schema, {
    [MapperKind.OBJECT_FIELD]: (field) => prepareField(field),
    [MapperKind.SUBSCRIPTION_ROOT_FIELD]: (field) => prepareField(field, true),
  });
}
