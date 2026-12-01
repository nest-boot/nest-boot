import type { ResolverClassMetadata } from "./resolver-class-metadata.interface.js";

export interface TargetMetadataCollectionLike {
  resolver?: ResolverClassMetadata;
  _resolver?: ResolverClassMetadata;
}
