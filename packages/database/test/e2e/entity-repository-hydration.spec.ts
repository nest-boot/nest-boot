import { EntitySchema, ref, wrap } from "@mikro-orm/core";
import { MikroORM } from "@mikro-orm/pglite";
import { NotFoundException } from "@nestjs/common";

import { EntityRepository } from "../../src/repositories/entity.repository.js";

class ReferenceItem {
  id!: number;
  name!: string;
}

const schema = new EntitySchema({
  class: ReferenceItem,
  properties: {
    id: { type: "number", primary: true },
    name: { type: "string" },
  },
});

describe("EntityRepository reference hydration", () => {
  let orm: MikroORM;

  beforeAll(async () => {
    orm = await MikroORM.init({
      entities: [schema],
      entityRepository: EntityRepository,
      dbName: "memory://",
    });
    await orm.schema.create();
    await orm.em.fork().insertMany(ReferenceItem, [
      { id: 1, name: "First" },
      { id: 2, name: "Second" },
    ]);
  });

  afterAll(async () => {
    await orm.close(true);
  });

  it("hydrates an identity-map reference instead of returning only its ID", async () => {
    const em = orm.em.fork();
    const reference = em.getReference(ReferenceItem, 1);
    const repository = new EntityRepository(em, ReferenceItem);

    expect(wrap(reference).isInitialized()).toBe(false);
    const found = await repository.findOne(reference);
    expect(found).toBe(reference);
    expect(found?.name).toBe("First");
    expect(wrap(reference).isInitialized()).toBe(true);

    const refWrapper = ref(ReferenceItem, 2);
    const foundFromRef = await repository.findOneOrFail(refWrapper);
    expect(foundFromRef.name).toBe("Second");
  });

  it("does not treat a reference to a missing row as an existing entity", async () => {
    const em = orm.em.fork();
    em.getReference(ReferenceItem, 404);
    const repository = new EntityRepository(em, ReferenceItem);

    await expect(repository.findOne(404)).resolves.toBeNull();
    await expect(repository.findOneOrFail(404)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it("keeps initialized cache hits while batching references and missing IDs", async () => {
    const em = orm.em.fork();
    const loaded = await em.findOneOrFail(ReferenceItem, 1);
    const reference = em.getReference(ReferenceItem, 2);
    const find = vi.spyOn(em, "find");
    const repository = new EntityRepository(em, ReferenceItem);

    const result = await Promise.all([
      repository.findOne(1),
      repository.findOne(2),
      repository.findOne(404),
    ]);
    expect(result).toEqual([loaded, reference, null]);
    expect(reference.name).toBe("Second");
    expect(find).toHaveBeenCalledExactlyOnceWith(
      ReferenceItem,
      { id: { $in: [2, 404] } },
      { limit: 2 },
    );
  });
});
