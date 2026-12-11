import { EntityManager, EntitySchema } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import { getEntityManagerToken } from "@mikro-orm/nestjs";
import type { FactoryProvider } from "@nestjs/common";

import { BaseEntity } from "../entities/base.entity.js";
import { EntityRepository } from "../repositories/entity.repository.js";
import { createRepositoryProviders } from "./create-repository-providers.util.js";

// eslint-disable-next-line nest-boot/database-repository-definition -- Test fixture verifying legacy @Entity({ repository }) compatibility.
class CustomItemRepository extends EntityRepository<CustomItem> {}

// eslint-disable-next-line nest-boot/database-repository-definition -- Test fixture verifying runtime compatibility with @Entity({ repository }) option.
@Entity({ repository: () => CustomItemRepository })
class CustomItem extends BaseEntity {}

class SchemaItem {
  id!: number;
}

const schemaItem = new EntitySchema({
  class: SchemaItem,
  properties: { id: { type: "integer", primary: true } },
});

describe("createRepositoryProviders", () => {
  it("deduplicates entity-defined repositories and skips entities without one", () => {
    const providers = createRepositoryProviders([
      "dist/**/*.entity.js",
      CustomItem,
      schemaItem,
      CustomItem,
    ]) as FactoryProvider[];

    expect(providers.map((provider) => provider.provide)).toEqual([
      CustomItemRepository,
    ]);
    const repo = {};
    const getRepository = vi.fn(() => repo);
    for (const provider of providers) {
      expect(provider.inject).toEqual([EntityManager]);
      expect(provider.useFactory({ getRepository })).toBe(repo);
    }
    expect(getRepository).toHaveBeenCalledExactlyOnceWith(CustomItem);
  });

  it("scopes EntityManager injection tokens by contextName", () => {
    const [provider] = createRepositoryProviders(
      [CustomItem],
      "reporting",
    ) as FactoryProvider[];
    const repo = {};
    const getRepository = vi.fn(() => repo);

    expect(provider.provide).toBe(CustomItemRepository);
    expect(provider.inject).toEqual([getEntityManagerToken("reporting")]);
    expect(provider.useFactory({ getRepository })).toBe(repo);
    expect(getRepository).toHaveBeenCalledExactlyOnceWith(CustomItem);
  });
});
