/** Stable identity for an enum whose members are defined by the current application. */
export interface DynamicEnumType {
  /** Type name used by the GraphQL schema. */
  readonly name: string;
  /** Description exposed through introspection. */
  readonly description: string;
}
