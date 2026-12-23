/**
 * Public enum keys inferred from a built connection definition.
 * @template Definition - The result of a ConnectionBuilder chain
 */
export type OrderFieldKey<Definition extends { OrderField: object }> =
  keyof Definition["OrderField"] & string;
