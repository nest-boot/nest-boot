import type { FieldComplexityEstimatorArgs } from "@nest-boot/graphql";
import get from "es-toolkit/compat/get";
import {
  DirectiveLocation,
  getDirectiveValues,
  getNamedType,
  GraphQLDirective,
  GraphQLError,
  GraphQLInt,
  GraphQLList,
  GraphQLNonNull,
  GraphQLString,
  isCompositeType,
  TypeNameMetaFieldDef,
} from "graphql";

import type { ComplexityOptions } from "../interfaces/complexity-options.interface.js";

const complexity = new GraphQLDirective({
  name: "complexity",
  locations: [DirectiveLocation.FIELD_DEFINITION],
  args: {
    value: { type: new GraphQLNonNull(GraphQLInt) },
    multipliers: { type: new GraphQLList(new GraphQLNonNull(GraphQLString)) },
  },
});

/**
 * Prices a selection before execution or a single completed field during settlement.
 * @param input - Concrete field, arguments, child cost and optional resolved value.
 * @param rootMutation - Whether to charge the mutation base cost.
 * @param defaultComplexity - Cost of an unconfigured leaf.
 * @returns Points for this field, including its selected children during estimation.
 * @throws {GraphQLError} If the calculated cost is invalid.
 */
export function estimateFieldCost(
  input: FieldComplexityEstimatorArgs,
  rootMutation: boolean,
  defaultComplexity: number,
): number {
  const { field, childComplexity, resolved } = input;
  if (field === TypeNameMetaFieldDef) {
    return 0;
  }
  const directive =
    field.astNode &&
    (getDirectiveValues(complexity, field.astNode) as
      | ComplexityOptions
      | undefined);
  const { complexity: configured, mutationComplexity } = field.extensions;
  let cost: number | undefined;
  if (directive) {
    cost = (directive.value ?? 1) + childComplexity;
    // Multipliers reserve capacity. Settlement already visits each resolved field.
    if (!resolved) {
      for (const path of directive.multipliers ?? []) {
        const value: unknown = get(input.args, path);
        if (typeof value === "number") {
          cost *= value;
        } else if (Array.isArray(value)) {
          cost *= value.length;
        }
      }
    }
  } else if (typeof configured === "function") {
    cost = configured(input) as number | undefined;
  } else if (typeof configured === "number") {
    cost = configured + childComplexity;
  }
  const base = rootMutation
    ? typeof mutationComplexity === "number"
      ? mutationComplexity
      : 10
    : 0;
  cost ??= rootMutation
    ? childComplexity
    : isCompositeType(getNamedType(field.type))
      ? 1 + childComplexity
      : defaultComplexity;
  if (cost < 0 || base < 0 || !Number.isFinite(base + cost)) {
    throw new GraphQLError(
      "Field complexity must be a finite non-negative number.",
      {
        extensions: { code: "BAD_USER_INPUT", http: { status: 400 } },
      },
    );
  }
  return base + cost;
}
