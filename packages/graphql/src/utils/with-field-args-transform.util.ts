import type { GraphQLFieldConfig } from "graphql";

import { PREPARED_ARGS_EXTENSION } from "../graphql.constants.js";
import type { FieldArgsTransform } from "../types/field-args-transform.type.js";

type Field = GraphQLFieldConfig<unknown, unknown>;

/**
 * Appends a transform that Yoga runs before any resolver in an operation or accepted event.
 * Return the original arguments when unchanged. Prepared values may serve multiple parent rows.
 * @param field - The field to configure.
 * @param transform - Receives the current arguments, selected field nodes, coerced variables and field configuration.
 * @returns A new configuration with the transform registered.
 */
export function withFieldArgsTransform(
  field: Field,
  transform: FieldArgsTransform,
): Field {
  const previous = field.extensions?.[PREPARED_ARGS_EXTENSION] as
    | FieldArgsTransform
    | undefined;
  const prepare: FieldArgsTransform = previous
    ? async (args, info, config) =>
        await transform(await previous(args, info, config), info, config)
    : transform;
  return {
    ...field,
    extensions: { ...field.extensions, [PREPARED_ARGS_EXTENSION]: prepare },
  };
}
