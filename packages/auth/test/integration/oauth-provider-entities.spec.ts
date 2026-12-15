import { oauthProvider } from "@better-auth/oauth-provider";
import { EntityCaseNamingStrategy, MikroORM } from "@mikro-orm/core";
import { PgliteDriver } from "@mikro-orm/pglite";

import { authEntityMap } from "../../src/core/constants/auth-entity-map.constants.js";
import { oauthProviderEntityMap } from "../../src/oauth-provider/constants/oauth-provider-entity-map.constants.js";

it("maps Better Auth OAuth models and fields with the configured naming strategy", async () => {
  const { schema } = oauthProvider({
    loginPage: "/login",
    consentPage: "/consent",
    resources: ["https://api.example/resource"],
  });
  const models = { ...authEntityMap, ...oauthProviderEntityMap };
  const orm = new MikroORM({
    dbName: "memory://",
    driver: PgliteDriver,
    entities: Object.values(models),
    namingStrategy: EntityCaseNamingStrategy,
  });
  try {
    expect(Object.keys(oauthProviderEntityMap).sort()).toEqual(
      Object.keys(schema).sort(),
    );
    for (const [model, definition] of Object.entries(schema)) {
      const entity =
        oauthProviderEntityMap[model as keyof typeof oauthProviderEntityMap];
      const metadata = orm.getMetadata<object>(entity);
      expect(metadata.tableName).toBe(entity.name);
      for (const [name, field] of Object.entries(definition.fields)) {
        const relation = field.references;
        const property = metadata.props.find((prop) =>
          relation
            ? prop.targetMeta?.class ===
              models[relation.model as keyof typeof models]
            : prop.name === name,
        );
        const label = `${model}.${name}`;
        if (!property) {
          throw new Error(`Missing OAuth property: ${label}`);
        }
        if (relation) {
          expect(property.ref, label).toBe(true);
          expect(property.targetKey ?? "id", label).toBe(relation.field);
          expect(property.deleteRule, label).toBe(
            relation.onDelete ?? "cascade",
          );
        } else if (field.type === "json") {
          expect(property.columnTypes, label).toEqual(["jsonb"]);
        } else {
          expect(property.runtimeType.toLowerCase(), label).toBe(field.type);
        }
        // BaseEntity manages timestamps even when the provider omits them.
        if (name === "createdAt" || name === "updatedAt") {
          continue;
        }
        expect(!!property.nullable, label).toBe(field.required === false);
        if (field.unique) {
          expect(property.unique, label).toBe(true);
        }
        if (field.index) {
          expect(property.index, label).toBe(true);
        }
      }
    }
  } finally {
    await orm.close();
  }
});
