import { registerEnumType } from "@nest-boot/graphql";

/**
 * Specifies the direction for ordering query results.
 * @example
 * ```typescript
 * const order = {
 *   field: "createdAt",
 *   direction: OrderDirection.DESC,
 * };
 * ```
 */
export enum OrderDirection {
  /**
   * Ascending order (smallest to largest, A to Z, oldest to newest).
   */
  ASC = "ASC",

  /**
   * Descending order (largest to smallest, Z to A, newest to oldest).
   */
  DESC = "DESC",
}

registerEnumType(OrderDirection, {
  name: "OrderDirection",
  description:
    "Whether connection results sort in ascending or descending order.",
  valuesMap: {
    ASC: {
      description:
        "Ascending order (smallest to largest, A to Z, or earliest to latest for timestamps).",
    },
    DESC: {
      description:
        "Descending order (largest to smallest, Z to A, or latest to earliest for timestamps).",
    },
  },
});
