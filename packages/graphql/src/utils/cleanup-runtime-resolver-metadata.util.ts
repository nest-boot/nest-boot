import type { Type } from "@nestjs/common";
import { LazyMetadataStorage } from "@nestjs/graphql/dist/schema-builder/storages/lazy-metadata.storage.js";
import { TypeMetadataStorage } from "@nestjs/graphql/dist/schema-builder/storages/type-metadata.storage.js";

import type { LazyMetadataStorageInternal } from "../interfaces/lazy-metadata-storage-internal.interface.js";
import type { TypeMetadataStorageInternal } from "../interfaces/type-metadata-storage-internal.interface.js";

/**
 * Removes all entries targeting `runtimeResolver` from `@nestjs/graphql` `LazyMetadataStorage`
 * and `TypeMetadataStorage` after schema generation or failed decoration.
 * @param runtimeResolver - Container-local runtime resolver class to clean up.
 */
export function cleanupRuntimeResolverMetadata(runtimeResolver: Type): void {
  const lazyStorage =
    LazyMetadataStorage as unknown as LazyMetadataStorageInternal;
  const typeStorage =
    TypeMetadataStorage as unknown as TypeMetadataStorageInternal;
  lazyStorage.lazyMetadataByTarget.delete(runtimeResolver);

  const removeMatching = (items: { target: unknown }[]): void => {
    for (let i = items.length - 1; i >= 0; i -= 1) {
      if (items[i]?.target === runtimeResolver) {
        items.splice(i, 1);
      }
    }
  };

  removeMatching(typeStorage.queries);
  removeMatching(typeStorage.mutations);
  removeMatching(typeStorage.subscriptions);
  removeMatching(typeStorage.fieldResolvers);
  if (typeStorage.compiledResolvers) {
    removeMatching(typeStorage.compiledResolvers.queries);
    removeMatching(typeStorage.compiledResolvers.mutations);
    removeMatching(typeStorage.compiledResolvers.subscriptions);
  }

  const { all, storageList, storageMap } =
    typeStorage.metadataByTargetCollection;
  const targetCollection = storageMap.get(runtimeResolver);
  if (targetCollection) {
    storageMap.delete(runtimeResolver);
    const listIdx = storageList.indexOf(targetCollection);
    if (listIdx !== -1) {
      storageList.splice(listIdx, 1);
    }
  }
  removeMatching(all.resolver);
  removeMatching(all.objectType);
  removeMatching(all.inputType);
  removeMatching(all.argumentType);
  removeMatching(all.classDirectives);
  removeMatching(all.classExtensions);
  removeMatching(all.fieldDirectives);
  removeMatching(all.fieldExtensions);
  all.interface.delete(runtimeResolver);
}
