import { LazyMetadataStorage } from "@nestjs/graphql/dist/schema-builder/storages/lazy-metadata.storage.js";

import type { LazyMetadataStorageInternal } from "../interfaces/lazy-metadata-storage-internal.interface.js";

let cachedNoTargetBucket: (() => void)[] | undefined;

/**
 * Resolves and caches the shared `NO_TARGET_METADATA` callback array in `@nestjs/graphql`
 * `LazyMetadataStorage`.
 * @returns Mutable `NO_TARGET_METADATA` callback array.
 */
export function getNoTargetMetadataBucket(): (() => void)[] {
  if (cachedNoTargetBucket) {
    return cachedNoTargetBucket;
  }
  LazyMetadataStorage.store(() => undefined);
  const lazyStorage =
    LazyMetadataStorage as unknown as LazyMetadataStorageInternal;
  let resolvedBucket: (() => void)[] = [];
  for (const [key, bucket] of lazyStorage.lazyMetadataByTarget.entries()) {
    if (typeof key === "symbol" && key.description === "NO_TARGET_METADATA") {
      resolvedBucket = bucket;
      break;
    }
  }
  resolvedBucket.pop();
  cachedNoTargetBucket = resolvedBucket;
  return resolvedBucket;
}
