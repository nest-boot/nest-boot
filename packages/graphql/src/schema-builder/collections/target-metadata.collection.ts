import type { PropertyDirectiveMetadata } from "../interfaces/property-directive-metadata.interface.js";
import type { PropertyExtensionsMetadata } from "../interfaces/property-extensions-metadata.interface.js";
import type { PropertyMetadata } from "../interfaces/property-metadata.interface.js";
import type { ClassDirectiveMetadata } from "../types/class-directive-metadata.type.js";
import type { ClassExtensionsMetadata } from "../types/class-extensions-metadata.type.js";
import type { MethodArgsMetadata } from "../types/method-args-metadata.type.js";
import { MetadataList } from "./metadata-list.js";

export class TargetMetadataCollection {
  readonly fields = new Map<string, PropertyMetadata>();
  readonly params = new MetadataList<MethodArgsMetadata>();
  readonly fieldDirectives = new MetadataList<PropertyDirectiveMetadata>();
  readonly fieldExtensions = new MetadataList<PropertyExtensionsMetadata>();
  readonly classDirectives: ClassDirectiveMetadata[] = [];
  readonly classExtensions: ClassExtensionsMetadata[] = [];
}
