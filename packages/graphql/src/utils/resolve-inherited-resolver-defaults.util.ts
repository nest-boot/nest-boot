import type { Type } from "@nestjs/common";
import { RESOLVER_TYPE_METADATA } from "@nestjs/graphql/dist/graphql.constants.js";

import type { LazyMetadataStorageInternal } from "../interfaces/lazy-metadata-storage-internal.interface.js";
import type { TypeMetadataStorageInternal } from "../interfaces/type-metadata-storage-internal.interface.js";

/**
 * Loads `@nestjs/graphql` lazy class metadata along `target`'s prototype chain and resolves
 * inherited `{ typeFn, isAbstract }` defaults when `target` declares no own `@Resolver()`.
 * @param target - Placeholder or runtime resolver class.
 * @param typeStorage - Internal `TypeMetadataStorage` view.
 * @param lazyStorage - Internal `LazyMetadataStorage` view.
 * @returns Inherited `{ typeFn, isAbstract }` defaults.
 */
export function resolveInheritedResolverDefaults(
  target: Type,
  typeStorage: TypeMetadataStorageInternal,
  lazyStorage: LazyMetadataStorageInternal,
): { typeFn: (() => unknown) | undefined; isAbstract: boolean } {
  const lineage: unknown[] = [];
  for (
    let current: unknown = target;
    typeof current === "function" && current !== Function.prototype;
    current = Object.getPrototypeOf(current)
  ) {
    lineage.push(current);
  }
  lazyStorage.load(lineage, { skipFieldLazyMetadata: true });

  if (Reflect.hasOwnMetadata(RESOLVER_TYPE_METADATA, target)) {
    return { typeFn: undefined, isAbstract: false };
  }

  let inheritedIsAbstract: boolean | undefined;
  let inheritedTypeFn: (() => unknown) | undefined;
  let typeFnResolved = false;

  for (
    let current: unknown = Object.getPrototypeOf(target);
    typeof current === "function" && current !== Function.prototype;
    current = Object.getPrototypeOf(current)
  ) {
    const meta =
      typeStorage.metadataByTargetCollection.storageMap.get(current)?.resolver;
    const hasOwnType = Reflect.hasOwnMetadata(RESOLVER_TYPE_METADATA, current);
    if (
      inheritedIsAbstract === undefined &&
      (meta !== undefined || hasOwnType)
    ) {
      inheritedIsAbstract = Boolean(meta?.isAbstract);
    }
    if (!typeFnResolved && (meta?.typeFn !== undefined || hasOwnType)) {
      inheritedTypeFn = meta?.typeFn;
      typeFnResolved = true;
    }
    if (inheritedIsAbstract !== undefined && typeFnResolved) {
      break;
    }
  }

  return {
    typeFn: inheritedTypeFn,
    isAbstract: inheritedIsAbstract ?? false,
  };
}
