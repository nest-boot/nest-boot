import type { Type } from "@nestjs/common";
import { GraphQLSchemaFactory } from "@nestjs/graphql/dist/schema-builder/graphql-schema.factory.js";

import {
  placeholderResolvers,
  runtimeResolvers,
} from "../constants/create-dynamic-resolver.constants.js";
import { cleanupRuntimeResolverMetadata } from "./cleanup-runtime-resolver-metadata.util.js";
import { ensurePlaceholderResolverTypeMetadata } from "./ensure-placeholder-resolver-type-metadata.util.js";
import { ensureResolverTypeMetadata } from "./ensure-resolver-type-metadata.util.js";

let schemaFactoryHookInstalled = false;

/**
 * Installs an idempotent hook on `GraphQLSchemaFactory.prototype.create` so dynamic
 * resolver classes materialize their `@nestjs/graphql` `TypeMetadataStorage` entries only
 * during schema generation and release them immediately afterward.
 */
export function ensureSchemaFactoryHook(): void {
  if (schemaFactoryHookInstalled) {
    return;
  }
  const proto = GraphQLSchemaFactory.prototype as unknown as {
    create: (
      resolvers: readonly unknown[],
      ...rest: unknown[]
    ) => Promise<unknown>;
  };
  const originalCreate = proto.create;
  let pendingSchemaBuild: Promise<void> = Promise.resolve();
  schemaFactoryHookInstalled = true;
  proto.create = async function (
    this: unknown,
    resolvers: readonly unknown[],
    ...rest: unknown[]
  ): Promise<unknown> {
    const previousBuild = pendingSchemaBuild;
    let releaseBuild!: () => void;
    pendingSchemaBuild = new Promise<void>((resolve) => {
      releaseBuild = resolve;
    });
    await previousBuild;

    const activeRuntimeTargets: Type[] = [];
    const placeholderCleanups: (() => void)[] = [];
    try {
      for (const candidate of resolvers) {
        if (typeof candidate === "function") {
          if (runtimeResolvers.has(candidate as Type)) {
            activeRuntimeTargets.push(candidate as Type);
            ensureResolverTypeMetadata(candidate as Type);
          } else if (placeholderResolvers.has(candidate as Type)) {
            placeholderCleanups.push(
              ensurePlaceholderResolverTypeMetadata(candidate as Type),
            );
          }
        }
      }
      return await originalCreate.call(this, resolvers, ...rest);
    } finally {
      for (const cleanupPlaceholder of placeholderCleanups) {
        cleanupPlaceholder();
      }
      for (const target of activeRuntimeTargets) {
        cleanupRuntimeResolverMetadata(target);
      }
      releaseBuild();
    }
  };
}
