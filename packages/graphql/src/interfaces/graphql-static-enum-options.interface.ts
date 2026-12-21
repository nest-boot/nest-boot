import type { GraphQLEnumTypeOptions } from "./graphql-enum-type-options.interface.js";

interface MemberOptions {
  description: string;
  deprecationReason?: string;
  directives?: string[];
}

/** Documentation for the named members of a TypeScript enum. */
export interface GraphQLStaticEnumOptions<T> extends GraphQLEnumTypeOptions {
  valuesMap: Record<Extract<keyof T, string>, MemberOptions>;
}
