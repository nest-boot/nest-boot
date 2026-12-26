import { GraphQLError, GraphQLScalarType, Kind, type ValueNode } from "graphql";

/**
 * GraphQL scalar representing 64-bit signed atomic integer amounts (`bigint`) serialized as base-10 strings.
 */
export const GraphQLBillingBigInt = new GraphQLScalarType<bigint, string>({
  name: "BillingBigInt",
  description:
    "Signed 64-bit atomic integer amount serialized as a base-10 decimal string to preserve precision.",
  coerceOutputValue(value: unknown): string {
    if (typeof value === "bigint") {
      return value.toString();
    }
    if (typeof value === "number" && Number.isInteger(value)) {
      return BigInt(value).toString();
    }
    if (typeof value === "string" && /^[+-]?\d+$/.test(value.trim())) {
      return BigInt(value.trim()).toString();
    }
    throw new GraphQLError(
      `BillingBigInt cannot serialize non-integer value: ${String(value)}`,
    );
  },
  coerceInputValue(value: unknown): bigint {
    if (typeof value === "bigint") {
      return value;
    }
    if (typeof value === "number" && Number.isSafeInteger(value)) {
      return BigInt(value);
    }
    if (typeof value === "string" && /^[+-]?\d+$/.test(value.trim())) {
      return BigInt(value.trim());
    }
    throw new GraphQLError(
      `BillingBigInt expects a base-10 integer string; received ${String(value)}`,
    );
  },
  coerceInputLiteral(ast: ValueNode): bigint {
    if (
      (ast.kind === Kind.STRING || ast.kind === Kind.INT) &&
      /^[+-]?\d+$/.test(ast.value)
    ) {
      return BigInt(ast.value);
    }
    throw new GraphQLError(
      "BillingBigInt literal must be an integer or base-10 integer string.",
      { nodes: ast },
    );
  },
});
