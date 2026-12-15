import {
  type EntityClass,
  type EntityManager,
  type EntityProperty,
  unref,
} from "@mikro-orm/core";
import type { AdapterFactoryCustomizeAdapterCreator } from "better-auth/adapters";

import { authEntityMap } from "../../constants/auth-entity-map.constants.js";
import type { EntityMetadataResolver } from "../interfaces/entity-metadata-resolver.interface.js";
import type { EntityRecord } from "../types/entity-record.type.js";

type AdapterContext = Parameters<AdapterFactoryCustomizeAdapterCreator>[0];

/**
 * Returns helpers that map between adapter records and entity metadata.
 * @param em - Entity manager used for persistence.
 * @param entities - Entity classes registered for the operation.
 * @param context - Context used to resolve this operation.
 * @returns Helpers that map between adapter records and entity metadata.
 */
export function createEntityMetadataResolver(
  em: EntityManager,
  entities: typeof authEntityMap,
  context: AdapterContext,
): EntityMetadataResolver {
  const metadataCache = new Map<string, Record<string, EntityProperty>>();

  const getDefaultModelName = (model: string) =>
    context.getDefaultModelName(model);

  const getEntityClass = (model: string): EntityClass<object> => {
    const defaultModelName = getDefaultModelName(model);
    const entity = entities[defaultModelName as keyof typeof entities];

    if (!entity) {
      throw new Error(
        `No MikroORM entity is configured for Better Auth model "${defaultModelName}"`,
      );
    }

    return entity;
  };

  const getProperties = (model: string) => {
    const defaultModelName = getDefaultModelName(model);
    const cached = metadataCache.get(defaultModelName);

    if (cached) {
      return cached;
    }

    const metadata = em.getMetadata().get(getEntityClass(model));
    const properties = metadata.properties as Record<string, EntityProperty>;
    metadataCache.set(defaultModelName, properties);
    return properties;
  };

  const getPropertyName = (model: string, field: string) => {
    if (
      field === "id" &&
      getDefaultModelName(model) === "oauthClientAssertion"
    ) {
      return "digest";
    }
    const defaultFieldName = context.getDefaultFieldName({ field, model });
    const properties = getProperties(model);

    if (properties[defaultFieldName]) {
      return defaultFieldName;
    }
    // Better Auth exposes foreign keys as scalar IDs, MikroORM stores refs.
    if (defaultFieldName.endsWith("Id")) {
      const relation =
        defaultFieldName === "refreshId"
          ? "refreshToken"
          : defaultFieldName.slice(0, -2);
      if (properties[relation]?.ref) {
        return relation;
      }
    }
    if (properties[field]) {
      return field;
    }

    return (
      Object.entries(properties).find(([, property]) =>
        property.fieldNames.includes(field),
      )?.[0] ?? defaultFieldName
    );
  };

  const getColumnName = (model: string, field: string) => {
    const propertyName = getPropertyName(model, field);
    return getProperties(model)[propertyName]?.fieldNames[0] ?? field;
  };

  const toEntityData = (model: string, data: object) =>
    Object.fromEntries(
      Object.entries(data).map(([field, value]) => [
        getPropertyName(model, field),
        value,
      ]),
    );

  const toAdapterRecord = (model: string, entity: object) => {
    const defaultModelName = getDefaultModelName(model);
    const fields = context.schema[defaultModelName]?.fields;

    if (!fields) {
      return entity;
    }

    const entityRecord = entity as EntityRecord;
    const adapterRecord: EntityRecord = { ...entityRecord };
    let hasAliases = false;
    if (defaultModelName === "oauthClientAssertion") {
      adapterRecord.id = entityRecord.digest;
      hasAliases = true;
    }

    for (const defaultFieldName of Object.keys(fields)) {
      const adapterFieldName = context.getFieldName({
        field: defaultFieldName,
        model: defaultModelName,
      });
      const propertyName = getPropertyName(model, adapterFieldName);

      const property = getProperties(model)[propertyName];
      if (property?.ref) {
        // References expose their target key without loading the related row.
        const target = entityRecord[propertyName];
        adapterRecord[adapterFieldName] =
          target !== null && typeof target === "object"
            ? (unref(target) as EntityRecord)[property.targetKey ?? "id"]
            : target;
        if (adapterFieldName !== propertyName) {
          Reflect.deleteProperty(adapterRecord, propertyName);
        }
        hasAliases = true;
        continue;
      }

      if (adapterFieldName === propertyName) {
        continue;
      }

      adapterRecord[adapterFieldName] = entityRecord[propertyName];
      hasAliases = true;
    }

    return hasAliases ? adapterRecord : entity;
  };

  return {
    getColumnName,
    getEntityClass,
    getPropertyName,
    toAdapterRecord,
    toEntityData,
  };
}
