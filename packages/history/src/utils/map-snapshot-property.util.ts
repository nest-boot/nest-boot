import { type EntityProperty, ReferenceKind } from "@mikro-orm/core";
import { ManyToOne, Property } from "@mikro-orm/decorators/legacy";

/**
 * Copies storage options only. An old relation ID must survive deletion of its target.
 * @param target - History prototype.
 * @param name - Property name.
 * @param prop - Original mapping.
 */
export function mapSnapshotProperty(
  target: object,
  name: string,
  prop: EntityProperty,
) {
  const options = Object.fromEntries(
    Object.entries(prop).filter(([key]) =>
      [
        "fieldName",
        "fieldNames",
        "nullable",
        "length",
        "precision",
        "scale",
        "columnType",
        "columnTypes",
        "runtimeType",
        "collation",
        "enum",
        "items",
        "nativeEnumName",
        "array",
        "type",
        "unsigned",
      ].includes(key),
    ),
  );
  if (
    prop.kind === ReferenceKind.MANY_TO_ONE ||
    prop.kind === ReferenceKind.ONE_TO_ONE
  ) {
    ManyToOne({
      ...options,
      entity: prop.entity,
      ref: prop.ref,
      mapToPk: prop.mapToPk,
      createForeignKeyConstraint: false,
      cascade: [],
    })(target, name);
  } else {
    Property(options)(target, name);
  }
}
