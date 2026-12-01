import type { Type } from "@nestjs/common";
import { LazyMetadataStorage } from "@nestjs/graphql/dist/schema-builder/storages/lazy-metadata.storage.js";
import { TypeMetadataStorage } from "@nestjs/graphql/dist/schema-builder/storages/type-metadata.storage.js";

import {
  dynamicCallbacksByClass,
  savedDynamicMetadataByClass,
} from "../constants/create-dynamic-resolver.constants.js";
import type { LazyMetadataStorageInternal } from "../interfaces/lazy-metadata-storage-internal.interface.js";
import type { TypeMetadataStorageInternal } from "../interfaces/type-metadata-storage-internal.interface.js";
import { resolveInheritedResolverDefaults } from "./resolve-inherited-resolver-defaults.util.js";

/**
 * Materializes `target`'s resolver and class decorator metadata in `TypeMetadataStorage`.
 * @param target - Runtime resolver class.
 */
export function ensureResolverTypeMetadata(target: Type): void {
  const lazyStorage =
    LazyMetadataStorage as unknown as LazyMetadataStorageInternal;
  const typeStorage =
    TypeMetadataStorage as unknown as TypeMetadataStorageInternal;
  const inherited = resolveInheritedResolverDefaults(
    target,
    typeStorage,
    lazyStorage,
  );

  const saved = savedDynamicMetadataByClass.get(target);
  if (saved) {
    for (const directive of [...saved.classDirectives].reverse()) {
      typeStorage.addDirectiveMetadata(directive);
    }
    for (const ext of [...saved.classExtensions].reverse()) {
      typeStorage.addExtensionsMetadata(ext);
    }
    if (saved.resolver) {
      typeStorage.addResolverMetadata(saved.resolver);
    }
    return;
  }

  const pendingCallbacks = dynamicCallbacksByClass.get(target);
  if (pendingCallbacks) {
    dynamicCallbacksByClass.delete(target);
    for (const callback of pendingCallbacks) {
      callback();
    }
  }

  let resolverMeta =
    typeStorage.metadataByTargetCollection.storageMap.get(target)?.resolver;
  if (!resolverMeta) {
    resolverMeta = {
      target,
      typeFn: inherited.typeFn,
      isAbstract: inherited.isAbstract,
    };
    typeStorage.addResolverMetadata(resolverMeta);
  }

  const { all } = typeStorage.metadataByTargetCollection;
  savedDynamicMetadataByClass.set(target, {
    resolver: resolverMeta,
    classDirectives: all.classDirectives.filter(
      (item) => item.target === target,
    ),
    classExtensions: all.classExtensions.filter(
      (item) => item.target === target,
    ),
  });
}
