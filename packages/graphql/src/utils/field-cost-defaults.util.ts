import type { GraphQLFieldConfigArgumentMap } from "graphql";

import type { PropertyMetadata } from "../schema-builder/interfaces/property-metadata.interface.js";

type Pricing = Pick<PropertyMetadata, "cost" | "listSize">;
type Defaults = (args: GraphQLFieldConfigArgumentMap) => Pricing;

/**
 * Provides field defaults for generated output types at schema construction time.
 * @param defaults - Builds field pricing from the declared arguments.
 * @returns Class extensions for the generated type.
 */
export function fieldCostDefaults(defaults: Defaults) {
  return { nestBootFieldCostDefaults: defaults };
}
