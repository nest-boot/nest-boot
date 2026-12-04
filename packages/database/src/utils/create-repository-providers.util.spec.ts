import { EntityManager, EntitySchema } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import { getEntityManagerToken } from "@mikro-orm/nestjs";
import type { FactoryProvider } from "@nestjs/common";

import { TestEntity } from "../../test/entities/test.entity.js";
import { Repository } from "../decorators/repository.decorator.js";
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

@Repository(TestEntity)
class TestEntityRepository extends EntityRepository<TestEntity> {}

describe("createRepositoryProviders", () => {
  it("registers decorator-bound and entity-bound custom repositories while skipping entities without one", () => {
    const providers = createRepositoryProviders(
      ["dist/**/*.entity.js", CustomItem, schemaItem],
      [TestEntityRepository],
    ) as FactoryProvider[];

    expect(providers.map((provider) => provider.provide)).toEqual([
      TestEntityRepository,
      CustomItemRepository,
    ]);
    const repo = {};
    const getRepository = vi.fn(() => repo);
    for (const provider of providers) {
      expect(provider.inject).toEqual([EntityManager]);
      expect(provider.useFactory({ getRepository })).toBe(repo);
    }
    expect(getRepository).toHaveBeenNthCalledWith(1, TestEntity);
    expect(getRepository).toHaveBeenNthCalledWith(2, CustomItem);
  });

  it("deduplicates repositories present in both repositories and entity metadata", () => {
    const providers = createRepositoryProviders(
      [TestEntity],
      [TestEntityRepository, TestEntityRepository],
    ) as FactoryProvider[];

    expect(providers.map((provider) => provider.provide)).toEqual([
      TestEntityRepository,
    ]);
  });

  it("rejects distinct repository classes registered for the same entity", () => {
    @Repository(TestEntity)
    // eslint-disable-next-line nest-boot/database-repository-definition -- Intentional duplicate repository name testing entity conflict rejection.
    class DuplicateTestEntityRepository extends EntityRepository<TestEntity> {}

    expect(() =>
      createRepositoryProviders(
        [],
        [TestEntityRepository, DuplicateTestEntityRepository],
      ),
    ).toThrow(
      'Multiple repositories registered for entity "TestEntity": "TestEntityRepository" and "DuplicateTestEntityRepository".',
    );
  });

  it("rejects conflicting @Entity repository metadata and @Repository registrations", () => {
    @Repository(CustomItem)
    // eslint-disable-next-line nest-boot/database-repository-definition -- Intentional alternate repository name testing @Entity vs @Repository conflict detection.
    class ConflictingCustomItemRepository extends EntityRepository<CustomItem> {}

    expect(() =>
      createRepositoryProviders(
        [CustomItem],
        [ConflictingCustomItemRepository],
      ),
    ).toThrow(
      'Multiple repositories registered for entity "CustomItem": "ConflictingCustomItemRepository" and "CustomItemRepository".',
    );
  });

  it("throws when a repository class is missing @Repository", () => {
    // eslint-disable-next-line nest-boot/database-repository-definition -- Intentional undecorated EntityRepository subclass testing runtime error guard.
    class UndecoratedRepository extends EntityRepository<TestEntity> {}

    expect(() =>
      createRepositoryProviders([], [UndecoratedRepository]),
    ).toThrow(
      'Repository "UndecoratedRepository" must be decorated with @Repository(Entity).',
    );
  });

  it("scopes EntityManager injection tokens by contextName", () => {
    const [provider] = createRepositoryProviders(
      [],
      [TestEntityRepository],
      "reporting",
    ) as FactoryProvider[];
    const repo = {};
    const getRepository = vi.fn(() => repo);

    expect(provider.provide).toBe(TestEntityRepository);
    expect(provider.inject).toEqual([getEntityManagerToken("reporting")]);
    expect(provider.useFactory({ getRepository })).toBe(repo);
    expect(getRepository).toHaveBeenCalledExactlyOnceWith(TestEntity);
  });
});
