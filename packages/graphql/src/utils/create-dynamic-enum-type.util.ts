import { GraphQLScalarType } from "graphql";

/**
 * Declares a stable type reference for an enum whose members belong to one application.
 * @param options - Public GraphQL type metadata.
 * @param options.name - Enum name used by the schema.
 * @param options.description - Description exposed through introspection.
 * @returns A scalar reference replaced by DynamicEnumRegistry during schema generation.
 */
export function createDynamicEnumType(options: {
  name: string;
  description: string;
}) {
  return new GraphQLScalarType<string>({
    ...options,
    extensions: { nestBootDynamicEnum: true },
  });
}
