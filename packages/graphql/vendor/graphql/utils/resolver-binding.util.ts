import { GraphQLFieldResolver, GraphQLSchema, isObjectType } from "graphql";
import { FIELD_RESOLVER_COMPOSITION_METADATA } from "../graphql.constants.js";
import { FieldMiddleware } from "../interfaces/index.js";
import { TypeMetadataStorage } from "../schema-builder/storages/type-metadata.storage.js";
import { getTypeFieldMiddleware } from "../schema-builder/utils/get-type-field-middleware.util.js";
import { getTypeTarget } from "../schema-builder/utils/type-target.util.js";
import type { ResolversExplorerService } from "../services/resolvers-explorer.service.js";
import { decorateFieldResolverWithMiddleware } from "./decorate-field-resolver.util.js";

/**
 * Metadata that a field resolver decorated with field middleware can carry
 * (see "FIELD_RESOLVER_COMPOSITION_METADATA"): the resolver without any
 * middleware, and the middleware of the handler itself (global middleware
 * excluded). It lets the middleware of a model field run between the two, so
 * that the global middleware still runs first.
 */
interface FieldResolverComposition {
  resolve: (...args: unknown[]) => unknown;
  middleware: FieldMiddleware[];
}

type FieldResolver = GraphQLFieldResolver<unknown, unknown>;

/** Bind Nest handlers directly to the generated fields, preserving model middleware. */
export function bindResolvers(
  schema: GraphQLSchema,
  resolvers: ReturnType<ResolversExplorerService["explore"]>,
  globalMiddleware: FieldMiddleware[],
) {
  const roots = new Set([
    schema.getQueryType(),
    schema.getMutationType(),
    schema.getSubscriptionType(),
  ]);
  for (const root of roots) {
    if (!root) continue;
    const fields = root.getFields();
    for (const [name, handler] of Object.entries(resolvers[root.name] ?? {})) {
      const field = fields[name];
      if (!field) continue;
      if (typeof handler === "function")
        field.resolve = handler as FieldResolver;
      else {
        field.subscribe = handler.subscribe;
        field.resolve = handler.resolve;
      }
    }
  }
  for (const type of Object.values(schema.getTypeMap())) {
    if (!isObjectType(type) || roots.has(type)) continue;
    const target = getTypeTarget(type);
    if (!target) continue;
    for (const field of Object.values(type.getFields())) {
      const binding = TypeMetadataStorage.getFieldResolverBinding(
        target,
        field.name,
      );
      if (!binding) continue;
      const handler = resolvers[binding.host]?.[field.name];
      if (typeof handler !== "function") {
        throw new Error(
          `No resolver is bound for field "${type.name}.${field.name}".`,
        );
      }
      const model = binding.field;
      const middleware = model
        ? [
            ...(model.middleware ?? []),
            ...getTypeFieldMiddleware(model, target),
          ]
        : [];
      field.resolve = withModelFieldMiddleware(
        handler as FieldResolver,
        middleware,
        globalMiddleware,
      );
    }
  }
}

/**
 * Wraps the resolver bound to a field with the middleware that the model
 * declares for that field (which the resolver generated for the field runs
 * too), instead of dropping that middleware.
 */
function withModelFieldMiddleware(
  resolve: FieldResolver,
  modelMiddleware: FieldMiddleware[],
  globalMiddleware: FieldMiddleware[],
): FieldResolver {
  if (modelMiddleware.length === 0) {
    return resolve;
  }
  const composition: FieldResolverComposition | undefined = Reflect.getMetadata(
    FIELD_RESOLVER_COMPOSITION_METADATA,
    resolve,
  );
  if (!composition) {
    return decorateFieldResolverWithMiddleware(
      (...args) =>
        () =>
          resolve(...args),
      modelMiddleware,
    );
  }
  // The global middleware first, then the model's and the handler's, each once
  return decorateFieldResolverWithMiddleware(
    (...args) =>
      () =>
        composition.resolve(...args),
    [
      ...globalMiddleware,
      ...modelMiddleware.filter(
        (middleware) => !composition.middleware.includes(middleware),
      ),
      ...composition.middleware,
    ],
  );
}
