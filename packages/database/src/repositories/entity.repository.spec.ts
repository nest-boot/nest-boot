import { EntityManager, QueryOrder, Reference } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { NotFoundException } from "@nestjs/common";

import { EntityRepository } from "./entity.repository.js";

class TestEntity {
  id!: number;
  name?: string;
}

class CustomPkEntity {
  uuid!: string;
  title?: string;
}

/**
 * Returns an entity configured for the test.
 * @param id - Identifier of the record to construct.
 * @param data - Additional fields to assign.
 * @returns Constructed TestEntity instance.
 */
function createEntity(id: number, data: Partial<TestEntity> = {}) {
  return Object.assign(new TestEntity(), {
    id,
    ...data,
  });
}

/**
 * Returns a mocked SqlEntityManager and its query spies.
 * @param primaryKeys - Optional metadata primary key list for TestEntity.
 * @returns Mocked EntityManager, UnitOfWork spy, and method spies.
 */
function createEntityManager(primaryKeys?: string[]) {
  const getContext = vi.fn();
  const getById = vi.fn();
  const removeStack = new Set<unknown>();
  const tryFlush = vi.fn().mockResolvedValue(undefined);
  const shouldRefresh = vi.fn((_meta: unknown, _target: unknown) => false);
  const findMetadata = vi.fn(() =>
    primaryKeys ? { primaryKeys, relations: [] } : undefined,
  );
  const em = {
    count: vi.fn(),
    create: vi.fn((_entityClass, data) => createEntity(data.id, data)),
    find: vi.fn(),
    findOne: vi.fn(),
    findOneOrFail: vi.fn(),
    getContext,
    getMetadata: vi.fn(() => ({ find: findMetadata })),
    getUnitOfWork: vi.fn(() => ({
      getById,
      getRemoveStack: () => removeStack,
    })),
    shouldRefresh,
    tryFlush,
  };
  getContext.mockImplementation(() => em);

  return {
    em: em as unknown as SqlEntityManager,
    findMetadata,
    getById,
    removeStack,
    shouldRefresh,
    tryFlush,
    mocks: em,
  };
}

describe("EntityRepository", () => {
  it("delegates plain filter queries to super.findOne", async () => {
    const { em, mocks } = createEntityManager();
    const entity = createEntity(1);
    mocks.findOne.mockResolvedValue(entity);
    const repository = new EntityRepository(em, TestEntity);

    await expect(repository.findOne({ name: "found" })).resolves.toBe(entity);
    expect(mocks.findOne).toHaveBeenCalledWith(
      TestEntity,
      { name: "found" },
      undefined,
    );
  });

  it("bypasses DataLoader when findOne options are supplied", async () => {
    const { em, mocks } = createEntityManager();
    const entity = createEntity(1, { name: "populated" });
    mocks.findOne.mockResolvedValue(entity);
    const repository = new EntityRepository(em, TestEntity);

    await expect(
      repository.findOne(1, { populate: ["name"] as never }),
    ).resolves.toBe(entity);

    expect(mocks.find).not.toHaveBeenCalled();
    expect(mocks.findOne).toHaveBeenCalledWith(TestEntity, 1, {
      populate: ["name"],
    });
  });

  it("returns initialized entities from UnitOfWork without querying", async () => {
    const { em, getById, mocks } = createEntityManager();
    const entity = createEntity(1);
    Object.defineProperty(entity, "__helper", {
      value: { isInitialized: () => true },
    });
    getById.mockReturnValue(entity);
    const repository = new EntityRepository(em, TestEntity);

    await expect(repository.findOne(1)).resolves.toBe(entity);
    expect(getById).toHaveBeenCalledWith(TestEntity, 1);
    expect(mocks.find).not.toHaveBeenCalled();
  });

  it("batches concurrent findOne calls and deduplicates repeated IDs", async () => {
    const { em, mocks } = createEntityManager();
    mocks.find.mockImplementation((_entityClass, where) =>
      where.id.$in.map((id: number) => createEntity(id)),
    );
    const repository = new EntityRepository(em, TestEntity);

    const results = await Promise.all([
      repository.findOne(1),
      repository.findOne(2),
      repository.findOne(1),
      repository.findOne(3),
    ]);

    expect(results).toEqual([
      createEntity(1),
      createEntity(2),
      createEntity(1),
      createEntity(3),
    ]);
    expect(mocks.find).toHaveBeenCalledTimes(1);
    expect(mocks.find).toHaveBeenCalledWith(
      TestEntity,
      { id: { $in: [1, 2, 3] } },
      { limit: 3 },
    );
  });

  it("supports custom single primary key properties from metadata", async () => {
    const { em, mocks } = createEntityManager(["uuid"]);
    const entity = Object.assign(new CustomPkEntity(), {
      uuid: "u-1",
      title: "hello",
    });
    mocks.find.mockResolvedValue([entity]);
    const repository = new EntityRepository(em, CustomPkEntity);

    await expect(repository.findOne("u-1")).resolves.toBe(entity);
    expect(mocks.find).toHaveBeenCalledWith(
      CustomPkEntity,
      { uuid: { $in: ["u-1"] } },
      { limit: 1 },
    );
  });

  it("falls back to super.findOne for composite primary keys", async () => {
    const { em, mocks } = createEntityManager(["tenantId", "id"]);
    const entity = createEntity(1);
    mocks.findOne.mockResolvedValue(entity);
    const repository = new EntityRepository(em, TestEntity);

    await expect(repository.findOne([1, 2] as never)).resolves.toBe(entity);
    expect(mocks.find).not.toHaveBeenCalled();
    expect(mocks.findOne).toHaveBeenCalledWith(TestEntity, [1, 2], undefined);
  });

  it("isolates batches per resolved contextual EntityManager", async () => {
    const root = createEntityManager();
    const firstContext = createEntityManager();
    const secondContext = createEntityManager();
    let currentContext = firstContext.em as unknown as EntityManager;
    root.mocks.getContext.mockImplementation(() => currentContext);
    firstContext.mocks.find.mockImplementation((_entityClass, where) =>
      where.id.$in.map((id: number) => createEntity(id)),
    );
    secondContext.mocks.find.mockImplementation((_entityClass, where) =>
      where.id.$in.map((id: number) => createEntity(id)),
    );
    const repository = new EntityRepository(root.em, TestEntity);

    const firstBatch = [repository.findOne(1), repository.findOne(2)];
    currentContext = secondContext.em;
    const secondBatch = [repository.findOne(3), repository.findOne(4)];

    await expect(Promise.all([...firstBatch, ...secondBatch])).resolves.toEqual(
      [createEntity(1), createEntity(2), createEntity(3), createEntity(4)],
    );
    expect(firstContext.mocks.find).toHaveBeenCalledTimes(1);
    expect(firstContext.mocks.find.mock.calls[0][1]).toEqual({
      id: { $in: [1, 2] },
    });
    expect(secondContext.mocks.find).toHaveBeenCalledTimes(1);
    expect(secondContext.mocks.find.mock.calls[0][1]).toEqual({
      id: { $in: [3, 4] },
    });
  });

  it("resolves entity instances and Reference wrappers by their primary key", async () => {
    const { em, mocks } = createEntityManager();
    const entity = createEntity(3, { name: "resolved" });
    const wrappedEntity = createEntity(3);
    Object.defineProperty(wrappedEntity, "__helper", {
      value: { __meta: { primaryKeys: ["id"] } },
    });
    mocks.find.mockResolvedValue([entity]);
    const repository = new EntityRepository(em, TestEntity);

    await expect(repository.findOne(createEntity(3))).resolves.toBe(entity);
    await expect(
      repository.findOne(new Reference(wrappedEntity)),
    ).resolves.toBe(entity);
  });

  it("throws NotFoundException in findOneOrFail when missing", async () => {
    const { em, mocks } = createEntityManager();
    mocks.find.mockResolvedValue([]);
    const repository = new EntityRepository(em, TestEntity);

    await expect(repository.findOneOrFail(404)).rejects.toThrow(
      new NotFoundException("TestEntity not found"),
    );

    const customError = new Error("custom");
    mocks.findOneOrFail.mockRejectedValueOnce(customError);
    await expect(
      repository.findOneOrFail(404, { failHandler: () => customError }),
    ).rejects.toBe(customError);
    expect(mocks.findOneOrFail).toHaveBeenCalledWith(TestEntity, 404, {
      failHandler: expect.any(Function),
    });
  });

  it("passes through native count and find methods", async () => {
    const { em, mocks } = createEntityManager();
    const entities = [createEntity(1)];
    mocks.find.mockResolvedValue(entities);
    mocks.count.mockResolvedValue(1);
    const repository = new EntityRepository(em, TestEntity);

    await expect(repository.find({ name: "a" }, { limit: 5 })).resolves.toBe(
      entities,
    );
    await expect(
      repository.count({ name: "a" }, { schema: "tenant_a" }),
    ).resolves.toBe(1);

    expect(mocks.find).toHaveBeenCalledWith(
      TestEntity,
      { name: "a" },
      { limit: 5 },
    );
    expect(mocks.count).toHaveBeenCalledWith(
      TestEntity,
      { name: "a" },
      { schema: "tenant_a" },
    );
  });

  it("iterates entities in chunks by ascending primary key", async () => {
    const { em, mocks } = createEntityManager(["id"]);
    const firstChunk = [createEntity(1), createEntity(2)];
    const secondChunk = [createEntity(3)];
    mocks.find
      .mockResolvedValueOnce(firstChunk)
      .mockResolvedValueOnce(secondChunk);
    const callback = vi.fn();
    const repository = new EntityRepository(em, TestEntity);

    await expect(
      repository.chunkById({ name: "active" }, { limit: 2 }, callback),
    ).resolves.toBe(repository);

    expect(callback).toHaveBeenNthCalledWith(1, firstChunk);
    expect(callback).toHaveBeenNthCalledWith(2, secondChunk);
    expect(mocks.find).toHaveBeenNthCalledWith(
      2,
      TestEntity,
      {
        $and: [{ name: "active" }, { id: { $gt: 2 } }],
      },
      {
        limit: 2,
        orderBy: { id: QueryOrder.ASC },
      },
    );
  });

  it("validates EntityManager context and runs tryFlush before reading identity map", async () => {
    const { em, mocks, tryFlush } = createEntityManager(["id"]);
    mocks.find.mockResolvedValue([createEntity(1)]);
    const repository = new EntityRepository(em, TestEntity);

    await expect(repository.findOne(1)).resolves.toEqual(createEntity(1));
    expect(mocks.getContext).toHaveBeenCalledWith();
    expect(tryFlush).toHaveBeenCalledWith(TestEntity, {});
  });

  it("falls back to super.findOne for Date and typed array inputs", async () => {
    const { em, mocks } = createEntityManager(["id"]);
    const entity = createEntity(1);
    const createdAt = new Date("2025-01-01T00:00:00Z");
    const bytes = new Uint8Array([1, 2, 3]);
    mocks.findOne.mockResolvedValue(entity);
    const repository = new EntityRepository(em, TestEntity);

    await expect(repository.findOne(createdAt as never)).resolves.toBe(entity);
    await expect(repository.findOne(bytes as never)).resolves.toBe(entity);
    expect(mocks.find).not.toHaveBeenCalled();
    expect(mocks.findOne).toHaveBeenNthCalledWith(
      1,
      TestEntity,
      createdAt,
      undefined,
    );
    expect(mocks.findOne).toHaveBeenNthCalledWith(
      2,
      TestEntity,
      bytes,
      undefined,
    );
  });

  it("skips entities queued for removal or requiring refresh in UnitOfWork", async () => {
    const { em, getById, mocks, removeStack, shouldRefresh } =
      createEntityManager(["id"]);
    const queuedRemoval = createEntity(1);
    const partialEntity = createEntity(2);
    const hydratedEntity = createEntity(2, { name: "hydrated" });
    for (const entry of [queuedRemoval, partialEntity]) {
      Object.defineProperty(entry, "__helper", {
        value: { isInitialized: () => true },
      });
    }
    removeStack.add(queuedRemoval);
    getById.mockImplementation((_entityClass, id: number) =>
      id === 1 ? queuedRemoval : id === 2 ? partialEntity : undefined,
    );
    shouldRefresh.mockImplementation(
      (_meta, target) => target === partialEntity,
    );
    mocks.find.mockResolvedValue([hydratedEntity]);
    const repository = new EntityRepository(em, TestEntity);

    const results = await Promise.all([
      repository.findOne(1),
      repository.findOne(2),
    ]);
    expect(results).toEqual([null, hydratedEntity]);
    expect(mocks.find).toHaveBeenCalledWith(
      TestEntity,
      { id: { $in: [1, 2] } },
      { limit: 2 },
    );
  });

  it("stops chunk iteration when no entities are found", async () => {
    const { em, mocks } = createEntityManager();
    mocks.find.mockResolvedValue([]);
    const callback = vi.fn();
    const repository = new EntityRepository(em, TestEntity);

    await expect(
      repository.chunkById({}, { limit: 2 }, callback),
    ).resolves.toBe(repository);

    expect(callback).not.toHaveBeenCalled();
    expect(mocks.find).toHaveBeenCalledTimes(1);
  });

  it("rejects non-positive limit values in chunkById", async () => {
    const { em } = createEntityManager(["id"]);
    const repository = new EntityRepository(em, TestEntity);

    await expect(
      repository.chunkById({}, { limit: 0 }, vi.fn()),
    ).rejects.toThrow("chunkById limit must be a positive integer.");
    await expect(
      repository.chunkById({}, { limit: -5 }, vi.fn()),
    ).rejects.toThrow("chunkById limit must be a positive integer.");
  });

  it("scopes identity-map checks, flushes, and batches to the captured em.schema", async () => {
    const { em, getById, mocks, shouldRefresh, tryFlush } = createEntityManager(
      ["id"],
    );
    const tenantAEntity = createEntity(1, { name: "tenant-a" });
    const tenantBEntity = createEntity(1, { name: "tenant-b" });
    const tenantBEntity2 = createEntity(2, { name: "tenant-b-2" });
    const existingTenantA = createEntity(2, { name: "cached-a" });
    Object.defineProperty(existingTenantA, "__helper", {
      value: { isInitialized: () => true },
    });
    getById.mockImplementation((_entityClass, id: number, schema?: string) =>
      id === 2 && schema === "tenant_a" ? existingTenantA : undefined,
    );
    mocks.find.mockImplementation((_entityClass, _where, opts) =>
      opts?.schema === "tenant_a"
        ? [tenantAEntity]
        : [tenantBEntity, tenantBEntity2],
    );
    const repository = new EntityRepository(em, TestEntity);

    (mocks as { schema?: string }).schema = "tenant_a";
    const firstLookup = repository.findOne(1);
    const cachedLookup = repository.findOne(2);
    (mocks as { schema?: string }).schema = "tenant_b";
    const secondLookup = repository.findOne(1);
    const missInTenantB = repository.findOne(2);

    await expect(
      Promise.all([firstLookup, cachedLookup, secondLookup, missInTenantB]),
    ).resolves.toEqual([
      tenantAEntity,
      existingTenantA,
      tenantBEntity,
      tenantBEntity2,
    ]);

    expect(tryFlush).toHaveBeenCalledWith(TestEntity, { schema: "tenant_a" });
    expect(tryFlush).toHaveBeenCalledWith(TestEntity, { schema: "tenant_b" });
    expect(getById).toHaveBeenCalledWith(TestEntity, 2, "tenant_a");
    expect(getById).toHaveBeenCalledWith(TestEntity, 2, "tenant_b");
    expect(shouldRefresh).toHaveBeenCalledWith(
      { primaryKeys: ["id"], relations: [] },
      existingTenantA,
      { schema: "tenant_a" },
    );
    expect(mocks.find).toHaveBeenNthCalledWith(
      1,
      TestEntity,
      { id: { $in: [1] } },
      { schema: "tenant_a", limit: 1 },
    );
    expect(mocks.find).toHaveBeenNthCalledWith(
      2,
      TestEntity,
      { id: { $in: [1, 2] } },
      { schema: "tenant_b", limit: 2 },
    );
  });

  it("preserves the default NotFoundException handler when options.failHandler is undefined", async () => {
    const { em, mocks } = createEntityManager();
    const expected = new Error("missing");
    mocks.findOneOrFail.mockRejectedValueOnce(expected);
    const repository = new EntityRepository(em, TestEntity);

    await expect(
      repository.findOneOrFail(404, {
        populate: ["name"] as never,
        failHandler: undefined,
      }),
    ).rejects.toBe(expected);

    const passedOptions = mocks.findOneOrFail.mock.calls[0][2] as {
      failHandler: () => Error;
    };
    expect(passedOptions.failHandler()).toBeInstanceOf(NotFoundException);
  });

  it("supports Date primary keys in chunkById and fails fast on missing cursor IDs", async () => {
    const firstCursor = new Date("2025-01-01T00:00:00.000Z");
    const secondCursor = new Date("2025-01-02T00:00:00.000Z");
    const { em, mocks } = createEntityManager(["createdAt"]);
    mocks.find
      .mockResolvedValueOnce([{ createdAt: firstCursor }])
      .mockResolvedValueOnce([{ createdAt: secondCursor }])
      .mockResolvedValueOnce([]);
    const callback = vi.fn();
    const repository = new EntityRepository(em, TestEntity);

    await repository.chunkById({}, { limit: 1 }, callback);
    expect(callback).toHaveBeenCalledTimes(2);
    expect(mocks.find).toHaveBeenNthCalledWith(
      2,
      TestEntity,
      { $and: [{}, { createdAt: { $gt: firstCursor } }] },
      { limit: 1, orderBy: { createdAt: QueryOrder.ASC } },
    );

    const uninvokedCallback = vi.fn();
    mocks.find.mockResolvedValueOnce([{ notCreatedAt: 1 }]);
    await expect(
      repository.chunkById({}, { limit: 1 }, uninvokedCallback),
    ).rejects.toThrow(
      'chunkById requires a comparable scalar primary key ("createdAt") on TestEntity.',
    );
    expect(uninvokedCallback).not.toHaveBeenCalled();
  });

  it("normalizes UUID primary keys and delegates non-canonical or collated primary keys", async () => {
    const { em, findMetadata, mocks } = createEntityManager(["uuid"]);
    const canonical = "550e8400-e29b-41d4-a716-446655440000";
    const entity = Object.assign(new CustomPkEntity(), { uuid: canonical });
    findMetadata.mockReturnValue({
      primaryKeys: ["uuid"],
      relations: [],
      properties: { uuid: { type: "uuid", columnTypes: ["uuid"] } },
    } as never);
    mocks.find.mockResolvedValueOnce([entity]);
    const repository = new EntityRepository(em, CustomPkEntity);

    await expect(repository.findOne(canonical.toUpperCase())).resolves.toBe(
      entity,
    );
    expect(mocks.find).toHaveBeenCalledWith(
      CustomPkEntity,
      { uuid: { $in: [canonical] } },
      { limit: 1 },
    );

    mocks.findOne.mockResolvedValueOnce(entity);
    const unhyphenated = canonical.replaceAll("-", "");
    await expect(repository.findOne(unhyphenated)).resolves.toBe(entity);
    expect(mocks.findOne).toHaveBeenCalledWith(
      CustomPkEntity,
      unhyphenated,
      undefined,
    );

    findMetadata.mockReturnValue({
      primaryKeys: ["uuid"],
      relations: [],
      properties: {
        uuid: { type: "string", columnTypes: ["citext"], collation: "C" },
      },
    } as never);
    mocks.findOne.mockResolvedValueOnce(entity);
    await expect(repository.findOne(canonical.toUpperCase())).resolves.toBe(
      entity,
    );
    expect(mocks.find).toHaveBeenCalledTimes(1);
  });
});
