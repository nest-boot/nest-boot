export class AmbiguousOutputTypeNameError extends Error {
  constructor(typeName: string) {
    super(
      `Cannot resolve the output type "${typeName}" by name because multiple types are registered with this name. Reference the class directly or limit the types registered with GraphQLModule.forFeature().`,
    );
  }
}
