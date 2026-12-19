import type { CostEstimator } from "@nest-boot/graphql";
import { getNamedType } from "graphql";

import { FILTER_METADATA_EXTENSION } from "../graphql-connection.constants.js";
import type { ConnectionMetadata } from "../interfaces/index.js";
import { estimateConnectionFilterComplexity } from "./estimate-connection-filter-complexity.util.js";
import { filterComplexity } from "./filter-complexity.util.js";

/**
 * Price the count using the same search and filter rules as the connection.
 * @param context - Count field and its effective arguments.
 * @returns Base cost plus filters and selected fields.
 */
export const countComplexity: CostEstimator = (context) => {
  const { field, args } = context;
  const filter = field.args.find(({ name }) => name === "filter");
  const metadata = getNamedType(filter?.type)?.extensions[
    FILTER_METADATA_EXTENSION
  ] as
    | Pick<ConnectionMetadata<object>, "fieldOptionsMap" | "filterQuerySchema">
    | undefined;
  return (
    10 +
    context.childComplexity +
    (metadata
      ? estimateConnectionFilterComplexity(args, metadata)
      : filterComplexity(args.filter))
  );
};
