import {
  ClassDirectiveMetadata,
  ClassExtensionsMetadata,
  MethodArgsMetadata,
  PropertyDirectiveMetadata,
  PropertyExtensionsMetadata,
  PropertyMetadata,
} from "../metadata/index.js";

class MetadataList<T> extends Map<string, T[]> {
  forName(name: string) {
    let items = this.get(name);
    if (!items) {
      items = [];
      this.set(name, items);
    }
    return items;
  }
}

export class TargetMetadataCollection {
  readonly fields = new Map<string, PropertyMetadata>();
  readonly params = new MetadataList<MethodArgsMetadata>();
  readonly fieldDirectives = new MetadataList<PropertyDirectiveMetadata>();
  readonly fieldExtensions = new MetadataList<PropertyExtensionsMetadata>();
  readonly classDirectives: ClassDirectiveMetadata[] = [];
  readonly classExtensions: ClassExtensionsMetadata[] = [];
}
