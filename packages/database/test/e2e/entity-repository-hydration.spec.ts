import { t, wrap } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { MikroORM } from "@mikro-orm/pglite";
import { NotFoundException } from "@nestjs/common";

import { BaseEntity } from "../../src/entities/base.entity.js";
import { EntityRepository } from "../../src/repositories/entity.repository.js";

const MISSING_UUID = "01945000-0000-7000-8000-000000000404";

@Entity()
class ReferenceItem extends BaseEntity {
  @Property({ type: t.text })
  name!: string;
}

describe("EntityRepository reference hydration", () => {
  let orm: MikroORM;
  let firstId: string;
  let secondId: string;

  beforeAll(async () => {
    orm = await MikroORM.init({
      entities: [ReferenceItem],
      entityRepository: EntityRepository,
      dbName: "memory://",
    });
    await orm.schema.create();
    const em = orm.em.fork();
    const first = em.create(ReferenceItem, { name: "First" });
    const second = em.create(ReferenceItem, { name: "Second" });
    await em.persist([first, second]).flush();
    firstId = first.id;
    secondId = second.id;
  });

  afterAll(async () => {
    await orm.close(true);
  });

  it("hydrates an identity-map reference instead of returning only its ID", async () => {
    const em = orm.em.fork();
    const reference = em.getReference(ReferenceItem, firstId);
    const repository = new EntityRepository(em, ReferenceItem);

    expect(wrap(reference).isInitialized()).toBe(false);
    const found = await repository.load(reference);
    expect(found).toBe(reference);
    expect(found?.name).toBe("First");
    expect(wrap(reference).isInitialized()).toBe(true);

    const secondReference = em.getReference(ReferenceItem, secondId);
    const foundFromRef = await repository.loadOrFail(secondReference);
    expect(foundFromRef).toBe(secondReference);
    expect(foundFromRef.name).toBe("Second");
  });

  it("does not treat a reference to a missing row as an existing entity", async () => {
    const em = orm.em.fork();
    em.getReference(ReferenceItem, MISSING_UUID);
    const repository = new EntityRepository(em, ReferenceItem);

    await expect(repository.load(MISSING_UUID)).resolves.toBeNull();
    await expect(repository.loadOrFail(MISSING_UUID)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(repository.findOneOrFail(MISSING_UUID)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it("keeps initialized cache hits while batching references and missing IDs", async () => {
    const em = orm.em.fork();
    const loaded = await em.findOneOrFail(ReferenceItem, firstId);
    const reference = em.getReference(ReferenceItem, secondId);
    const find = vi.spyOn(em, "find");
    const repository = new EntityRepository(em, ReferenceItem);

    const result = await Promise.all([
      repository.load(firstId),
      repository.load(secondId),
      repository.load(MISSING_UUID),
    ]);
    expect(result).toEqual([loaded, reference, null]);
    expect(reference.name).toBe("Second");
    expect(find).toHaveBeenCalledExactlyOnceWith(
      ReferenceItem,
      { id: { $in: [secondId, MISSING_UUID] } },
      { limit: 2 },
    );
  });
});
