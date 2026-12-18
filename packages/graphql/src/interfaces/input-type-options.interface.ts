/**
 * Interface defining options that can be passed to `@InputType()` decorator.
 */
export interface InputTypeOptions {
  /**
   * Description of the input type.
   */
  description?: string;
  /**
   * If `true`, type will not be registered in the schema.
   */
  isAbstract?: boolean;
  /**
   * If 'true', the input type will be '@oneOf' type.
   * More info about '@oneOf' types in the [GraphQL spec](https://spec.graphql.org/September2025/#sec-OneOf-Input-Objects).
   */
  isOneOf?: boolean;
}
