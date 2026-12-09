import { GraphQLError, GraphQLScalarType, Kind } from "graphql";

import { coerceDate, dateErrorMessage } from "../utils/coerce-date.util.js";

export const GraphQLDate = new GraphQLScalarType<string>({
  name: "Date",
  description:
    "A Gregorian calendar date in YYYY-MM-DD format, with no time or timezone.",
  serialize: coerceDate,
  parseValue: coerceDate,
  parseLiteral(node) {
    if (node.kind !== Kind.STRING) {
      throw new GraphQLError(dateErrorMessage, { nodes: node });
    }
    return coerceDate(node.value);
  },
});
