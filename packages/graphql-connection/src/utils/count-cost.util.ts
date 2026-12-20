import type { Cost } from "@nest-boot/graphql";
import { getNamedType, type GraphQLInputType } from "graphql";

import { FILTER_METADATA_EXTENSION } from "../graphql-connection.constants.js";
import type { ConnectionMetadata } from "../interfaces/index.js";
import { estimateConnectionFilterCost } from "./estimate-connection-filter-cost.util.js";
import { filterCost } from "./filter-cost.util.js";

/**
 * Price the count using the same search and filter rules as the connection.
 * @param filterType Type of the filter argument on this count field.
 * @returns Cost of the count resolver, excluding child selections.
 */
export function countCost(filterType?: GraphQLInputType): Cost {
  const metadata = getNamedType(filterType)?.extensions[
    FILTER_METADATA_EXTENSION
  ] as
    | Pick<ConnectionMetadata<object>, "fieldOptionsMap" | "filterQuerySchema">
    | undefined;
  return (args) =>
    10 +
    (metadata
      ? estimateConnectionFilterCost(args, metadata)
      : filterCost(args.filter));
}
