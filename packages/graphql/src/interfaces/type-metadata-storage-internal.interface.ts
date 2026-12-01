import type { ClassDirectiveMetadataLike } from "./class-directive-metadata-like.interface.js";
import type { ClassExtensionsMetadataLike } from "./class-extensions-metadata-like.interface.js";
import type { ResolverClassMetadata } from "./resolver-class-metadata.interface.js";
import type { TargetMetadataCollectionLike } from "./target-metadata-collection-like.interface.js";

export interface TypeMetadataStorageInternal {
  queries: { target: unknown }[];
  mutations: { target: unknown }[];
  subscriptions: { target: unknown }[];
  fieldResolvers: { target: unknown }[];
  compiledResolvers?: {
    queries: { target: unknown }[];
    mutations: { target: unknown }[];
    subscriptions: { target: unknown }[];
  };
  addResolverMetadata: (metadata: ResolverClassMetadata) => void;
  addDirectiveMetadata: (metadata: ClassDirectiveMetadataLike) => void;
  addExtensionsMetadata: (metadata: ClassExtensionsMetadataLike) => void;
  metadataByTargetCollection: {
    storageMap: Map<unknown, TargetMetadataCollectionLike>;
    storageList: TargetMetadataCollectionLike[];
    all: {
      argumentType: { target: unknown }[];
      inputType: { target: unknown }[];
      objectType: { target: unknown }[];
      resolver: { target: unknown }[];
      classDirectives: ClassDirectiveMetadataLike[];
      classExtensions: ClassExtensionsMetadataLike[];
      fieldDirectives: { target: unknown }[];
      fieldExtensions: { target: unknown }[];
      interface: Map<unknown, { target: unknown }>;
    };
  };
}
