export interface LazyMetadataStorageInternal {
  lazyMetadataByTarget: Map<unknown, (() => void)[]>;
  load: (
    types?: unknown[],
    options?: { skipFieldLazyMetadata?: boolean },
  ) => void;
}
