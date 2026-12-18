import { GraphQLScalarType } from "graphql";

/**
 * @param instance Instance supplying the implementation.
 * @param funcKey Scalar method to bind.
 * @returns Scalar method bound to the provider, if implemented.
 */
function bindInstanceContext(
  instance: Partial<GraphQLScalarType>,
  funcKey: keyof GraphQLScalarType,
) {
  return instance[funcKey]
    ? (instance[funcKey] as (...args: any[]) => unknown).bind(instance)
    : undefined;
}

/**
 * @param instance Instance supplying the implementation.
 * @param funcKey Scalar method to bind.
 * @returns Input parser that rejects invalid null results.
 */
function bindInputParser(
  instance: Partial<GraphQLScalarType>,
  funcKey: "parseValue" | "parseLiteral",
) {
  const parse = bindInstanceContext(instance, funcKey);
  // "CustomScalar" parsers may return "null" for input they cannot parse, but
  // graphql-js only treats "undefined" (or a thrown error) as invalid and never
  // passes "null" to a parser, so a "null" result would slip through non-null
  // positions. Report it to graphql-js as "undefined" instead.
  return parse && ((...args: unknown[]) => parse(...args) ?? undefined);
}

/**
 * @param name Name exposed in the schema.
 * @param instance Instance supplying the implementation.
 * @returns GraphQL scalar backed by this provider.
 */
export function createScalarType(
  name: string,
  instance: Partial<GraphQLScalarType>,
) {
  return new GraphQLScalarType({
    name,
    description: instance.description,
    specifiedByURL: instance.specifiedByURL,
    extensions: instance.extensions,
    coerceInputValue: bindInputParser(instance, "parseValue"),
    coerceOutputValue: bindInstanceContext(instance, "serialize"),
    coerceInputLiteral: bindInputParser(instance, "parseLiteral"),
  });
}
