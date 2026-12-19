import { EntityManager, QueryOrder, ValidationError } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { NotFoundException } from "@nestjs/common";

import { BaseEntity } from "../entities/base.entity.js";
import { EntityRepository } from "./entity.repository.js";

const ID_1 = "01945000-0000-7000-8000-000000000001";
const ID_2 = "01945000-0000-7000-8000-000000000002";
const ID_3 = "01945000-0000-7000-8000-000000000003";
const ID_4 = "01945000-0000-7000-8000-000000000004";
const ID_404 = "01945000-0000-7000-8000-000000000404";

class TestEntity extends BaseEntity {
  name?: string;
}

class OtherEntity extends BaseEntity {
  name?: string;
}

class LegacyRecord {
  id!: number;
  name?: string;
}

/**
 * Returns a TestEntity instance configured for unit tests.
 * @param id - UUID identifier of the record to construct.
 * @param data - Additional fields to assign.
 * @returns Constructed TestEntity instance.
 */
function createEntity(id: string, data: Partial<TestEntity> = {}) {
  return Object.assign(new TestEntity(), {
    id,
    ...data,
  });
}

/**
 * Returns a mocked SqlEntityManager and its query spies.
 * @param primaryKeys - Optional metadata primary key list for the target entity.
 * @returns Mocked EntityManager, UnitOfWork spy, and method spies.
 */
function createEntityManager(primaryKeys?: string[]) {
  const getContext = vi.fn();
  const getById = vi.fn();
  const removeStack = new Set<unknown>();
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
  };
  getContext.mockImplementation(() => em);

  return {
    em: em as unknown as SqlEntityManager,
    findMetadata,
    getById,
    removeStack,
    shouldRefresh,
    mocks: em,
  };
}

describe("EntityRepository", () => {
  it("delegates findOne directly to super.findOne without DataLoader batching", async () => {
    const { em, mocks } = createEntityManager(["id"]);
    const entity = createEntity(ID_1);
    mocks.findOne.mockResolvedValue(entity);
    const repository = new EntityRepository(em, TestEntity);

    await expect(repository.findOne({ name: "found" })).resolves.toBe(entity);
    await expect(repository.findOne(ID_1)).resolves.toBe(entity);
    await expect(
      repository.findOne(ID_1, { populate: ["name"] as never }),
    ).resolves.toBe(entity);
    expect(mocks.find).not.toHaveBeenCalled();
    expect(mocks.findOne).toHaveBeenNthCalledWith(
      1,
      TestEntity,
      { name: "found" },
      undefined,
    );
    expect(mocks.findOne).toHaveBeenNthCalledWith(
      2,
      TestEntity,
      ID_1,
      undefined,
    );
    expect(mocks.findOne).toHaveBeenNthCalledWith(3, TestEntity, ID_1, {
      populate: ["name"],
    });
  });

  it("delegates findOneOrFail to super.findOneOrFail with a default NotFoundException failHandler", async () => {
    const { em, mocks } = createEntityManager(["id"]);
    const repository = new EntityRepository(em, TestEntity);

    const defaultNotFound = new NotFoundException("TestEntity not found");
    mocks.findOneOrFail.mockRejectedValueOnce(defaultNotFound);
    await expect(repository.findOneOrFail(ID_404)).rejects.toThrow(
      defaultNotFound,
    );

    const passedDefaultOptions = mocks.findOneOrFail.mock.calls[0][2] as {
      failHandler: (entityName: string, where: unknown) => Error;
    };
    const defaultError = passedDefaultOptions.failHandler("testEntity", ID_404);
    expect(defaultError).toBeInstanceOf(NotFoundException);
    expect(defaultError.message).toBe("TestEntity not found");

    const customError = new Error("custom");
    mocks.findOneOrFail.mockRejectedValueOnce(customError);
    await expect(
      repository.findOneOrFail(ID_404, { failHandler: () => customError }),
    ).rejects.toBe(customError);

    mocks.findOneOrFail.mockRejectedValueOnce(defaultNotFound);
    await expect(
      repository.findOneOrFail(ID_404, {
        populate: ["name"] as never,
        failHandler: undefined,
      }),
    ).rejects.toThrow(defaultNotFound);

    const passedFallbackOptions = mocks.findOneOrFail.mock.calls[2][2] as {
      failHandler: (entityName: string, where: unknown) => Error;
    };
    const fallbackError = passedFallbackOptions.failHandler(
      "testEntity",
      ID_404,
    );
    expect(fallbackError).toBeInstanceOf(NotFoundException);
    expect(fallbackError.message).toBe("TestEntity not found");

    const globalError = new Error("global-handler-error");
    const globalStrictError = new Error("global-strict-error");
    (mocks as { config?: { get: (key: string) => unknown } }).config = {
      get: (key: string) =>
        key === "findExactlyOneOrFailHandler"
          ? () => globalStrictError
          : () => globalError,
    };
    mocks.findOneOrFail.mockRejectedValueOnce(globalError);
    await expect(repository.findOneOrFail(ID_404)).rejects.toBe(globalError);
    const passedGlobalOptions = mocks.findOneOrFail.mock.calls[3][2] as {
      failHandler: (entityName: string, where: unknown) => Error;
    };
    expect(passedGlobalOptions.failHandler("testEntity", ID_404)).toBe(
      globalError,
    );

    mocks.findOneOrFail.mockRejectedValueOnce(globalStrictError);
    await expect(
      repository.findOneOrFail(ID_404, { strict: true }),
    ).rejects.toBe(globalStrictError);
    const passedStrictOptions = mocks.findOneOrFail.mock.calls[4][2] as {
      failHandler: (entityName: string, where: unknown) => Error;
    };
    expect(passedStrictOptions.failHandler("testEntity", ID_404)).toBe(
      globalStrictError,
    );
  });

  it("returns null from load and throws NotFoundException from loadOrFail on non-UUID strings without querying", async () => {
    const { em, mocks } = createEntityManager(["id"]);
    const repository = new EntityRepository(em, TestEntity);

    await expect(repository.load("not-a-uuid")).resolves.toBeNull();
    await expect(repository.load(null as never)).resolves.toBeNull();
    await expect(repository.load(undefined as never)).resolves.toBeNull();
    await expect(repository.loadOrFail("not-a-uuid")).rejects.toThrow(
      new NotFoundException("TestEntity not found"),
    );
    expect(mocks.find).not.toHaveBeenCalled();
    expect(mocks.findOne).not.toHaveBeenCalled();
  });

  it("returns initialized entities from UnitOfWork without querying", async () => {
    const { em, getById, mocks } = createEntityManager(["id"]);
    const entity = createEntity(ID_1);
    Object.defineProperty(entity, "__helper", {
      value: { isInitialized: () => true },
    });
    getById.mockReturnValue(entity);
    const repository = new EntityRepository(em, TestEntity);

    await expect(repository.load(ID_1)).resolves.toBe(entity);
    expect(getById).toHaveBeenCalledWith(TestEntity, ID_1);
    expect(mocks.find).not.toHaveBeenCalled();
  });

  it("batches concurrent load calls, normalizes UUID casing, and deduplicates repeated IDs", async () => {
    const { em, mocks } = createEntityManager(["id"]);
    mocks.find.mockImplementation((_entityClass, where) =>
      where.id.$in.map((id: string) => createEntity(id)),
    );
    const repository = new EntityRepository(em, TestEntity);

    const results = await Promise.all([
      repository.load(ID_1),
      repository.load(ID_2),
      repository.load(ID_1.toUpperCase()),
      repository.load(ID_3),
    ]);

    expect(results).toEqual([
      createEntity(ID_1),
      createEntity(ID_2),
      createEntity(ID_1),
      createEntity(ID_3),
    ]);
    expect(mocks.find).toHaveBeenCalledTimes(1);
    expect(mocks.find).toHaveBeenCalledWith(
      TestEntity,
      { id: { $in: [ID_1, ID_2, ID_3] } },
      { limit: 3, disableIdentityMap: false },
    );
  });

  it("delegates non-BaseEntity fallback findOne to super and rejects load and chunkById", async () => {
    const { em, mocks } = createEntityManager(["id"]);
    const legacy = Object.assign(new LegacyRecord(), { id: 1 });
    mocks.findOne.mockResolvedValue(legacy);
    const repository = new EntityRepository(
      em,
      LegacyRecord as never,
    ) as unknown as EntityRepository<TestEntity>;

    await expect(repository.findOne(1 as never)).resolves.toBe(legacy);
    expect(mocks.find).not.toHaveBeenCalled();
    expect(mocks.findOne).toHaveBeenCalledWith(LegacyRecord, 1, undefined);
    await expect(repository.load(ID_1)).rejects.toThrow(
      'load requires a BaseEntity with a single "id" primary key on LegacyRecord.',
    );
    await expect(
      repository.chunkById({}, { limit: 1 }, vi.fn()),
    ).rejects.toThrow(
      'chunkById requires a BaseEntity with a single "id" primary key on LegacyRecord.',
    );
  });

  it("isolates load batches per resolved contextual EntityManager", async () => {
    const root = createEntityManager(["id"]);
    const firstContext = createEntityManager(["id"]);
    const secondContext = createEntityManager(["id"]);
    let currentContext = firstContext.em as unknown as EntityManager;
    root.mocks.getContext.mockImplementation(() => currentContext);
    firstContext.mocks.find.mockImplementation((_entityClass, where) =>
      where.id.$in.map((id: string) => createEntity(id)),
    );
    secondContext.mocks.find.mockImplementation((_entityClass, where) =>
      where.id.$in.map((id: string) => createEntity(id)),
    );
    const repository = new EntityRepository(root.em, TestEntity);

    const firstBatch = [repository.load(ID_1), repository.load(ID_2)];
    currentContext = secondContext.em;
    const secondBatch = [repository.load(ID_3), repository.load(ID_4)];

    await expect(Promise.all([...firstBatch, ...secondBatch])).resolves.toEqual(
      [
        createEntity(ID_1),
        createEntity(ID_2),
        createEntity(ID_3),
        createEntity(ID_4),
      ],
    );
    expect(firstContext.mocks.find).toHaveBeenCalledTimes(1);
    expect(firstContext.mocks.find.mock.calls[0][1]).toEqual({
      id: { $in: [ID_1, ID_2] },
    });
    expect(secondContext.mocks.find).toHaveBeenCalledTimes(1);
    expect(secondContext.mocks.find.mock.calls[0][1]).toEqual({
      id: { $in: [ID_3, ID_4] },
    });
  });

  it("accepts BaseEntity instances and rejects mismatched entity classes in load", async () => {
    const { em, mocks } = createEntityManager(["id"]);
    const entity = createEntity(ID_3, { name: "resolved" });
    mocks.find.mockResolvedValue([entity]);
    const repository = new EntityRepository(em, TestEntity);

    await expect(repository.load(createEntity(ID_3))).resolves.toBe(entity);
    await expect(
      repository.load(createEntity(ID_3.toUpperCase())),
    ).resolves.toBe(entity);

    const wrongEntity = Object.assign(new OtherEntity(), { id: ID_1 });
    await expect(repository.load(wrongEntity)).rejects.toThrow(ValidationError);
  });

  it("still batches concurrent reads when the identity map is disabled globally", async () => {
    const { em, mocks, getById } = createEntityManager(["id"]);
    (mocks as { config?: { get: (key: string) => unknown } }).config = {
      get: (key: string) => key === "disableIdentityMap",
    };
    const entity = createEntity(ID_1);
    mocks.find.mockResolvedValue([entity]);
    const repository = new EntityRepository(em, TestEntity);

    await expect(
      Promise.all([repository.load(ID_1), repository.load(ID_2)]),
    ).resolves.toEqual([entity, null]);
    expect(getById).not.toHaveBeenCalled();
    expect(mocks.find).toHaveBeenCalledTimes(1);
    expect(mocks.find).toHaveBeenCalledWith(
      TestEntity,
      { id: { $in: [ID_1, ID_2] } },
      { limit: 2, disableIdentityMap: true },
    );
  });

  it("supports custom failHandler in loadOrFail and keeps NotFoundException fallback when failHandler is undefined", async () => {
    const { em, mocks } = createEntityManager(["id"]);
    mocks.find.mockResolvedValue([]);
    const repository = new EntityRepository(em, TestEntity);

    await expect(repository.loadOrFail(ID_404)).rejects.toThrow(
      new NotFoundException("TestEntity not found"),
    );

    const customError = new Error("custom-load-error");
    await expect(
      repository.loadOrFail(ID_404, { failHandler: () => customError }),
    ).rejects.toBe(customError);

    await expect(
      repository.loadOrFail(ID_404, { failHandler: undefined }),
    ).rejects.toThrow(new NotFoundException("TestEntity not found"));

    const globalError = new Error("global-load-error");
    (mocks as { config?: { get: (key: string) => unknown } }).config = {
      get: (key: string) =>
        key === "findOneOrFailHandler" ? () => globalError : undefined,
    };
    await expect(repository.loadOrFail(ID_404)).rejects.toBe(globalError);
    await expect(repository.loadOrFail(createEntity(ID_404))).rejects.toBe(
      globalError,
    );
  });

  it("passes through native count and find methods", async () => {
    const { em, mocks } = createEntityManager(["id"]);
    const entities = [createEntity(ID_1)];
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

  it("iterates entities in chunks by ascending id and validates cursor presence before callback", async () => {
    const { em, mocks } = createEntityManager(["id"]);
    const firstChunk = [createEntity(ID_1), createEntity(ID_2)];
    const secondChunk = [createEntity(ID_3)];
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
        $and: [{ name: "active" }, { id: { $gt: ID_2 } }],
      },
      {
        limit: 2,
        orderBy: { id: QueryOrder.ASC },
      },
    );

    const uninvokedCallback = vi.fn();
    mocks.find.mockResolvedValueOnce([{ name: "missing-id" }]);
    await expect(
      repository.chunkById({}, { limit: 1 }, uninvokedCallback),
    ).rejects.toThrow(
      'chunkById requires a string "id" primary key on TestEntity.',
    );
    expect(uninvokedCallback).not.toHaveBeenCalled();
  });

  it("validates EntityManager context before reading identity map", async () => {
    const { em, mocks } = createEntityManager(["id"]);
    mocks.find.mockResolvedValue([createEntity(ID_1)]);
    const repository = new EntityRepository(em, TestEntity);

    await expect(repository.load(ID_1)).resolves.toEqual(createEntity(ID_1));
    expect(mocks.getContext).toHaveBeenCalledWith();
  });

  it("skips entities queued for removal or requiring refresh in UnitOfWork", async () => {
    const { em, getById, mocks, removeStack, shouldRefresh } =
      createEntityManager(["id"]);
    const queuedRemoval = createEntity(ID_1);
    const partialEntity = createEntity(ID_2);
    const hydratedEntity = createEntity(ID_2, { name: "hydrated" });
    for (const entry of [queuedRemoval, partialEntity]) {
      Object.defineProperty(entry, "__helper", {
        value: { isInitialized: () => true },
      });
    }
    removeStack.add(queuedRemoval);
    getById.mockImplementation((_entityClass, id: string) =>
      id === ID_1 ? queuedRemoval : id === ID_2 ? partialEntity : undefined,
    );
    shouldRefresh.mockImplementation(
      (_meta, target) => target === partialEntity,
    );
    mocks.find.mockResolvedValue([queuedRemoval, hydratedEntity]);
    const repository = new EntityRepository(em, TestEntity);

    const results = await Promise.all([
      repository.load(ID_1),
      repository.load(ID_2),
    ]);
    expect(results).toEqual([null, hydratedEntity]);
    expect(mocks.find).toHaveBeenCalledWith(
      TestEntity,
      { id: { $in: [ID_1, ID_2] } },
      { limit: 2, disableIdentityMap: false },
    );
  });

  it("stops chunk iteration when no entities are found and rejects non-positive limits", async () => {
    const { em, mocks } = createEntityManager(["id"]);
    mocks.find.mockResolvedValue([]);
    const callback = vi.fn();
    const repository = new EntityRepository(em, TestEntity);

    await expect(
      repository.chunkById({}, { limit: 2 }, callback),
    ).resolves.toBe(repository);

    expect(callback).not.toHaveBeenCalled();
    expect(mocks.find).toHaveBeenCalledTimes(1);

    await expect(
      repository.chunkById({}, { limit: 0 }, vi.fn()),
    ).rejects.toThrow("chunkById limit must be a positive integer.");
    await expect(
      repository.chunkById({}, { limit: -5 }, vi.fn()),
    ).rejects.toThrow("chunkById limit must be a positive integer.");
  });

  it("scopes identity-map checks and batches to the captured em.schema", async () => {
    const { em, getById, mocks, shouldRefresh } = createEntityManager(["id"]);
    const tenantAEntity = createEntity(ID_1, { name: "tenant-a" });
    const tenantBEntity = createEntity(ID_1, { name: "tenant-b" });
    const tenantBEntity2 = createEntity(ID_2, { name: "tenant-b-2" });
    const existingTenantA = createEntity(ID_2, { name: "cached-a" });
    Object.defineProperty(existingTenantA, "__helper", {
      value: { isInitialized: () => true },
    });
    getById.mockImplementation((_entityClass, id: string, schema?: string) =>
      id === ID_2 && schema === "tenant_a" ? existingTenantA : undefined,
    );
    mocks.find.mockImplementation((_entityClass, _where, opts) =>
      opts?.schema === "tenant_a"
        ? [tenantAEntity]
        : [tenantBEntity, tenantBEntity2],
    );
    const repository = new EntityRepository(em, TestEntity);

    (mocks as { schema?: string }).schema = "tenant_a";
    const firstLookup = repository.load(ID_1);
    const cachedLookup = repository.load(ID_2);
    (mocks as { schema?: string }).schema = "tenant_b";
    const secondLookup = repository.load(ID_1);
    const missInTenantB = repository.load(ID_2);

    await expect(
      Promise.all([firstLookup, cachedLookup, secondLookup, missInTenantB]),
    ).resolves.toEqual([
      tenantAEntity,
      existingTenantA,
      tenantBEntity,
      tenantBEntity2,
    ]);

    expect(getById).toHaveBeenCalledWith(TestEntity, ID_2, "tenant_a");
    expect(getById).toHaveBeenCalledWith(TestEntity, ID_2, "tenant_b");
    expect(shouldRefresh).toHaveBeenCalledWith(
      { primaryKeys: ["id"], relations: [] },
      existingTenantA,
      { schema: "tenant_a" },
    );
    expect(mocks.find).toHaveBeenNthCalledWith(
      1,
      TestEntity,
      { id: { $in: [ID_1] } },
      { schema: "tenant_a", limit: 1, disableIdentityMap: false },
    );
    expect(mocks.find).toHaveBeenNthCalledWith(
      2,
      TestEntity,
      { id: { $in: [ID_1, ID_2] } },
      { schema: "tenant_b", limit: 2, disableIdentityMap: false },
    );
  });

  it("bypasses identity map when an eager relation is not yet loaded", async () => {
    const { em, findMetadata, getById, mocks } = createEntityManager(["id"]);
    findMetadata.mockReturnValue({
      primaryKeys: ["id"],
      relations: [{ name: "owner", eager: true }] as never,
    });
    const partial = createEntity(ID_1);
    const hydrated = createEntity(ID_1, { name: "with-eager" });
    Object.defineProperty(partial, "__helper", {
      value: {
        isInitialized: () => true,
        __loadedProperties: new Set<string>(),
      },
    });
    getById.mockReturnValue(partial);
    mocks.find.mockResolvedValue([hydrated]);
    const repository = new EntityRepository(em, TestEntity);

    await expect(repository.load(ID_1)).resolves.toBe(hydrated);
    expect(mocks.find).toHaveBeenCalledTimes(1);
  });
});
