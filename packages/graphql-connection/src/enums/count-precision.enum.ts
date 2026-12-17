import type { GraphQLEnumOptions } from "@nest-boot/graphql";

/** Indicates whether a bounded count is exact or a lower bound. */
export enum CountPrecision {
  EXACT = "EXACT",
  AT_LEAST = "AT_LEAST",
}

/** GraphQL documentation for CountPrecision. */
export const countPrecisionEnum = {
  type: CountPrecision,
  name: "CountPrecision",
  description:
    "Indicates whether a returned record count is exact or a bounded lower estimate.",
  valuesMap: {
    EXACT: {
      description:
        "The returned `count` equals the exact total number of matching records.",
    },
    AT_LEAST: {
      description:
        "The returned `count` is a bounded lower limit; at least this many matching records exist.",
    },
  },
} satisfies GraphQLEnumOptions;
