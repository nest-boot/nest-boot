import { GraphQLFieldResolver, GraphQLSchema, isObjectType } from "graphql";

import { TypeMetadataStorage } from "../schema-builder/storages/type-metadata.storage.js";
import { getTypeTarget } from "../schema-builder/utils/get-type-target.util.js";
import type { ResolversExplorerService } from "../services/resolvers-explorer.service.js";

type FieldResolver = GraphQLFieldResolver<unknown, unknown>;

/**
 * Bind Nest handlers directly to the generated fields, including inherited handlers.
 * @param schema Schema for this application.
 * @param resolvers Resolver classes used by this schema.
 */
export function bindResolvers(
  schema: GraphQLSchema,
  resolvers: ReturnType<ResolversExplorerService["explore"]>,
) {
  const roots = new Set([
    schema.getQueryType(),
    schema.getMutationType(),
    schema.getSubscriptionType(),
  ]);
  for (const root of roots) {
    if (!root) {
      continue;
    }
    const fields = root.getFields();
    for (const [name, handler] of Object.entries(resolvers[root.name] ?? {})) {
      const field = fields[name];
      if (!field || !handler) {
        continue;
      }
      if (typeof handler === "function") {
        field.resolve = handler as FieldResolver;
      } else {
        field.subscribe = handler.subscribe;
        field.resolve = handler.resolve;
      }
    }
  }
  for (const type of Object.values(schema.getTypeMap())) {
    if (!isObjectType(type) || roots.has(type)) {
      continue;
    }
    const target = getTypeTarget(type);
    if (!target) {
      continue;
    }
    for (const field of Object.values(type.getFields())) {
      const host = TypeMetadataStorage.getFieldResolverHost(target, field.name);
      if (!host) {
        continue;
      }
      const handler = resolvers[host]?.[field.name];
      if (typeof handler !== "function") {
        throw new Error(
          `No resolver is bound for field "${type.name}.${field.name}".`,
        );
      }
      field.resolve = handler as FieldResolver;
    }
  }
}
