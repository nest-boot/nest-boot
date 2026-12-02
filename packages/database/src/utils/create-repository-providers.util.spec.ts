import {
  EntityManager,
  EntityRepository,
  EntitySchema,
  t,
} from "@mikro-orm/core";
import { Entity, PrimaryKey } from "@mikro-orm/decorators/legacy";
import { getEntityManagerToken, getRepositoryToken } from "@mikro-orm/nestjs";
import type { FactoryProvider } from "@nestjs/common";

import { TestEntity } from "../../test/entities/test.entity.js";
import { createRepositoryProviders } from "./create-repository-providers.util.js";

class CustomItemRepository extends EntityRepository<CustomItem> {}

@Entity({ repository: () => CustomItemRepository })
class CustomItem {
  @PrimaryKey({ type: t.integer })
  id!: number;
}

class SchemaItem {
  id!: number;
}

const schemaItem = new EntitySchema({
  class: SchemaItem,
  properties: { id: { type: "integer", primary: true } },
});

describe("createRepositoryProviders", () => {
  it("creates standard, custom, and schema repository providers while ignoring string paths", () => {
    const providers = createRepositoryProviders([
      "dist/**/*.entity.js",
      TestEntity,
      CustomItem,
      schemaItem,
    ]) as FactoryProvider[];

    expect(providers.map((provider) => provider.provide)).toEqual([
      getRepositoryToken(TestEntity),
      CustomItemRepository,
      getRepositoryToken(CustomItem),
      getRepositoryToken(schemaItem),
    ]);
    const repo = {};
    const getRepository = vi.fn(() => repo);
    for (const provider of providers) {
      expect(provider.inject).toEqual([EntityManager]);
      expect(provider.useFactory({ getRepository })).toBe(repo);
    }
  });

  it("scopes repository and entity manager tokens by contextName and delegates to em.getRepository", () => {
    const [provider] = createRepositoryProviders(
      [TestEntity],
      "reporting",
    ) as FactoryProvider[];
    const repo = {};
    const getRepository = vi.fn(() => repo);

    expect(provider.provide).toBe(getRepositoryToken(TestEntity, "reporting"));
    expect(provider.inject).toEqual([getEntityManagerToken("reporting")]);
    expect(provider.useFactory({ getRepository })).toBe(repo);
    expect(getRepository).toHaveBeenCalledExactlyOnceWith(TestEntity);
  });
});
