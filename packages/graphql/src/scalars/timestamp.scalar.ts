import {
  GraphQLError,
  GraphQLScalarType,
  Kind,
  print,
  ValueNode,
} from "graphql";

import { coerceTimestamp } from "../utils/coerce-timestamp.util.js";

export const GraphQLTimestamp = new GraphQLScalarType({
  name: "Timestamp",
  description:
    "`Date` type as integer. Type represents date and time as number of milliseconds from start of UNIX epoch.",
  // See "GraphQLISODateTime": default values are serialized as well.
  coerceOutputValue(value: unknown) {
    return coerceTimestamp(value).getTime();
  },
  coerceInputValue(value: unknown) {
    return coerceTimestamp(value);
  },
  coerceInputLiteral(ast: ValueNode) {
    if (ast.kind === Kind.INT) {
      return coerceTimestamp(parseInt(ast.value, 10));
    } else if (ast.kind === Kind.STRING) {
      return coerceTimestamp(ast.value);
    }
    throw new GraphQLError(
      `Timestamp cannot represent non-numeric value: ${print(ast)}`,
      { nodes: ast },
    );
  },
});
