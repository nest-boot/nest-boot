import {
  GraphQLError,
  GraphQLScalarType,
  Kind,
  print,
  ValueNode,
} from "graphql";

import { coerceDateTime } from "../utils/coerce-date-time.util.js";

export const GraphQLISODateTime = new GraphQLScalarType({
  name: "DateTime",
  description:
    "A date-time string at UTC, such as 2019-12-03T09:54:33Z, compliant with the date-time format.",
  coerceInputValue(value: unknown) {
    return coerceDateTime(value);
  },
  // Also called on default values (when the schema is printed, introspected
  // or rebuilt with "mapSchema()"), which may still be held in their input
  // form, so "null" here would silently replace the declared default.
  coerceOutputValue(value: unknown) {
    return coerceDateTime(value).toISOString();
  },
  coerceInputLiteral(ast: ValueNode) {
    if (ast.kind !== Kind.STRING) {
      throw new GraphQLError(
        `DateTime cannot represent non-string value: ${print(ast)}`,
        { nodes: ast },
      );
    }
    return coerceDateTime(ast.value);
  },
});
