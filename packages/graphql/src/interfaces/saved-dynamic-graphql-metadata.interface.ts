import type { ClassDirectiveMetadataLike } from "./class-directive-metadata-like.interface.js";
import type { ClassExtensionsMetadataLike } from "./class-extensions-metadata-like.interface.js";
import type { ResolverClassMetadata } from "./resolver-class-metadata.interface.js";

export interface SavedDynamicGraphQLMetadata {
  resolver?: ResolverClassMetadata;
  classDirectives: ClassDirectiveMetadataLike[];
  classExtensions: ClassExtensionsMetadataLike[];
}
