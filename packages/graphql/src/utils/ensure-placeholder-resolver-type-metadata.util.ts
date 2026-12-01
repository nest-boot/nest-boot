import type { Type } from "@nestjs/common";
import { LazyMetadataStorage } from "@nestjs/graphql/dist/schema-builder/storages/lazy-metadata.storage.js";
import { TypeMetadataStorage } from "@nestjs/graphql/dist/schema-builder/storages/type-metadata.storage.js";

import type { LazyMetadataStorageInternal } from "../interfaces/lazy-metadata-storage-internal.interface.js";
import type { TypeMetadataStorageInternal } from "../interfaces/type-metadata-storage-internal.interface.js";
import { resolveInheritedResolverDefaults } from "./resolve-inherited-resolver-defaults.util.js";

/**
 * Materializes minimal `@Resolver` metadata for a shared `resolver` placeholder during
 * `preview: true` schema builds and returns a cleanup callback for `finally`.
 * @param placeholder - Shared dynamic resolver placeholder class.
 * @returns Cleanup callback for `finally`.
 */
export function ensurePlaceholderResolverTypeMetadata(
  placeholder: Type,
): () => void {
  const lazyStorage =
    LazyMetadataStorage as unknown as LazyMetadataStorageInternal;
  const typeStorage =
    TypeMetadataStorage as unknown as TypeMetadataStorageInternal;
  const { all, storageList, storageMap } =
    typeStorage.metadataByTargetCollection;
  const inherited = resolveInheritedResolverDefaults(
    placeholder,
    typeStorage,
    lazyStorage,
  );

  const hadCollection = storageMap.has(placeholder);
  typeStorage.addResolverMetadata({
    target: placeholder,
    typeFn: inherited.typeFn,
    isAbstract: inherited.isAbstract,
  });

  return () => {
    for (let i = all.resolver.length - 1; i >= 0; i -= 1) {
      if (all.resolver[i]?.target === placeholder) {
        all.resolver.splice(i, 1);
      }
    }
    if (typeStorage.compiledResolvers) {
      for (const list of [
        typeStorage.compiledResolvers.queries,
        typeStorage.compiledResolvers.mutations,
        typeStorage.compiledResolvers.subscriptions,
      ]) {
        for (let i = list.length - 1; i >= 0; i -= 1) {
          if (list[i]?.target === placeholder) {
            list.splice(i, 1);
          }
        }
      }
    }
    const col = storageMap.get(placeholder);
    if (col) {
      delete col._resolver;
      if (!hadCollection) {
        storageMap.delete(placeholder);
        const idx = storageList.indexOf(col);
        if (idx !== -1) {
          storageList.splice(idx, 1);
        }
      }
    }
  };
}
