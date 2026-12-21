import {
  type EntityMetadata,
  type EntityProperty,
  ReferenceKind,
} from "@mikro-orm/core";

/**
 * Finds columns mapped by both a hidden composite constraint and an
 * unambiguous single-column property, independently of property names.
 * @param meta - Discovered metadata for one table.
 * @returns Single-column properties that own the shared column definitions.
 */
export function sharedColumnOwners(meta: EntityMetadata): Set<EntityProperty> {
  const constraints = meta.relations.filter(
    (prop) =>
      prop.kind === ReferenceKind.MANY_TO_ONE &&
      prop.mapToPk &&
      prop.hidden &&
      prop.persist !== false &&
      prop.fieldNames.length > 1,
  );
  const shared = new Set<EntityProperty>();
  if (!constraints.length) {
    return shared;
  }

  const owners = new Map<string, EntityProperty | undefined>();
  for (const prop of meta.props) {
    if (prop.persist === false || prop.fieldNames?.length !== 1) {
      continue;
    }
    const [name] = prop.fieldNames;
    owners.set(name, owners.has(name) ? undefined : prop);
  }

  for (const constraint of constraints) {
    const properties = constraint.fieldNames.map((name) => owners.get(name));
    if (properties.every((prop) => prop !== undefined)) {
      for (const prop of properties) {
        shared.add(prop);
      }
    }
  }
  return shared;
}
