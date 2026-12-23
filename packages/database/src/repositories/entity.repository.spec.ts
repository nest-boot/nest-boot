import { EntityManager, QueryOrder, ValidationError } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { NotFoundException } from "@nestjs/common";
import * as fc from "fast-check";

import { BaseEntity } from "../entities/base.entity.js";
import { EntityRepository } from "./entity.repository.js";

const ID_1 = "01945abc-0000-7000-8000-000000000001";
const ID_2 = "01945000-0000-7000-8000-000000000002";
const ID_3 = "01945def-0000-7000-8000-000000000003";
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
 * @param id - String identifier of the record to construct.
 * @param data - Additional fields to assign.
 * @returns Constructed TestEntity instance.
 */
function createEntity(id: string, data: Partial<TestEntity> = {}) {
  return Object.assign(new TestEntity(), { id }, data);
}

/**
 * Returns a mocked SqlEntityManager and its query spies.
 * @param primaryKeys - Optional metadata primary key list for the target entity.
 * @returns Mocked EntityManager, UnitOfWork spy, and method spies.
 */
function createEntityManager(primaryKeys?: string[]) {
  const getContext = vi.fn();
  const removeStack = new Set<unknown>();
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
    getSessionContext: vi.fn(),
    config: { get: vi.fn(), getSchema: vi.fn() },
    getMetadata: vi.fn(() => ({ find: findMetadata })),
    getUnitOfWork: vi.fn(() => ({
      getRemoveStack: () => removeStack,
    })),
  };
  getContext.mockImplementation(() => em);

  return {
    em: em as unknown as SqlEntityManager,
    removeStack,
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
      ...mocks.config,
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

  it("rejects a secondary lookup without field metadata", async () => {
    const { em } = createEntityManager();
    await expect(
      new EntityRepository(em, TestEntity).loadBy("name", "A"),
    ).rejects.toThrow(/mapped scalar property/);
  });

  it("rejects non-string IDs without querying", async () => {
    const { em, mocks } = createEntityManager(["id"]);
    const repository = new EntityRepository(em, TestEntity);

    await expect(repository.load(42 as never)).resolves.toBeNull();
    await expect(
      repository.load(createEntity(42 as never)),
    ).resolves.toBeNull();
    await expect(repository.load(null as never)).resolves.toBeNull();
    await expect(repository.load(undefined as never)).resolves.toBeNull();
    await expect(repository.loadOrFail(42 as never)).rejects.toThrow(
      new NotFoundException("TestEntity not found"),
    );
    expect(mocks.find).not.toHaveBeenCalled();
    expect(mocks.findOne).not.toHaveBeenCalled();
  });

  it("matches batched IDs by exact string equality independently of result order", async () => {
    const keys = fc.array(
      fc.oneof(
        fc.string({ unit: "binary", maxLength: 24 }),
        fc.bigInt().map(String),
      ),
      { minLength: 1, maxLength: 12 },
    );
    await fc.assert(
      fc.property(keys, async (ids) => {
        const { em, mocks } = createEntityManager(["id"]);
        const repository = new EntityRepository(em, TestEntity);
        const requested = [
          ...ids,
          ...ids.map((id) => id.toUpperCase()),
          ...ids,
        ];
        const unique = [...new Set(requested)];
        const rows = unique
          .filter((_, index) => index % 3 !== 2)
          .map((id) => createEntity(id))
          .reverse();
        mocks.find.mockResolvedValue(rows);
        const results = await Promise.all(
          requested.map((id, index) =>
            index % 2 === 0 ? repository.load(id) : repository.loadBy("id", id),
          ),
        );
        expect(results).toEqual(
          requested.map((id) => rows.find((row) => row.id === id) ?? null),
        );
        expect(mocks.find).toHaveBeenCalledExactlyOnceWith(
          TestEntity,
          { id: { $in: unique } },
          {
            limit: unique.length,
            disableIdentityMap: false,
            refresh: false,
            filters: false,
          },
        );
      }),
    );
  });

  it("shares exact string IDs across load and loadBy without mapped metadata", async () => {
    const { em, mocks } = createEntityManager();
    const upper = createEntity("AbC");
    const lower = createEntity("abc");
    const decimal = createEntity("9007199254740993");
    const empty = createEntity("");
    mocks.find.mockResolvedValue([lower, empty, upper, decimal]);
    const repository = new EntityRepository(em, TestEntity);

    const results = await Promise.all([
      repository.load(upper.id),
      repository.load(lower.id),
      repository.loadBy("id", upper.id),
      repository.loadByOrFail("id", decimal.id),
      repository.load(empty.id),
    ]);

    expect(results).toEqual([upper, lower, upper, decimal, empty]);
    expect(mocks.find).toHaveBeenCalledTimes(1);
    expect(mocks.find).toHaveBeenCalledWith(
      TestEntity,
      { id: { $in: [upper.id, lower.id, decimal.id, empty.id] } },
      { limit: 4, disableIdentityMap: false, refresh: false, filters: false },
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
    const entity = createEntity("Order_AbC", { name: "resolved" });
    mocks.find.mockResolvedValue([entity]);
    const repository = new EntityRepository(em, TestEntity);

    await expect(repository.load(createEntity(entity.id))).resolves.toBe(
      entity,
    );

    const wrongEntity = Object.assign(new OtherEntity(), { id: ID_1 });
    await expect(repository.load(wrongEntity)).rejects.toThrow(ValidationError);
  });

  it("batches implicit and explicit detached ID reads when the identity map is globally disabled", async () => {
    const { em, mocks } = createEntityManager(["id"]);
    mocks.config.get.mockImplementation((key) => key === "disableIdentityMap");
    const first = createEntity(ID_1);
    const second = createEntity(ID_2);
    mocks.find.mockResolvedValue([second, first]);
    const repository = new EntityRepository(em, TestEntity);
    const rows = await Promise.all([
      repository.load(ID_1),
      repository.loadBy("id", ID_2, { disableIdentityMap: true }),
    ]);
    expect(rows).toEqual([first, second]);
    expect(mocks.find).toHaveBeenCalledExactlyOnceWith(
      TestEntity,
      { id: { $in: [ID_1, ID_2] } },
      { limit: 2, disableIdentityMap: true, refresh: false, filters: false },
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
      ...mocks.config,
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
    const firstChunk = [createEntity("")];
    const secondChunk = [createEntity("Z")];
    mocks.find
      .mockResolvedValueOnce(firstChunk)
      .mockResolvedValueOnce(secondChunk)
      .mockResolvedValueOnce([]);
    const callback = vi.fn();
    const repository = new EntityRepository(em, TestEntity);

    await expect(
      repository.chunkById({ name: "active" }, { limit: 1 }, callback),
    ).resolves.toBe(repository);

    expect(callback).toHaveBeenNthCalledWith(1, firstChunk);
    expect(callback).toHaveBeenNthCalledWith(2, secondChunk);
    expect(mocks.find).toHaveBeenNthCalledWith(
      2,
      TestEntity,
      {
        $and: [{ name: "active" }, { id: { $gt: "" } }],
      },
      {
        limit: 1,
        orderBy: { id: QueryOrder.ASC },
      },
    );

    const uninvokedCallback = vi.fn();
    for (const last of [{ name: "missing-id" }, { id: 7 }, undefined]) {
      mocks.find.mockResolvedValueOnce([last]);
      await expect(
        repository.chunkById({}, { limit: 1 }, uninvokedCallback),
      ).rejects.toThrow(
        'chunkById requires a string "id" primary key on TestEntity.',
      );
    }
    expect(uninvokedCallback).not.toHaveBeenCalled();
  });

  it("skips entities queued for removal", async () => {
    const { em, mocks, removeStack } = createEntityManager(["id"]);
    const queuedRemoval = createEntity(ID_1);
    const hydratedEntity = createEntity(ID_2);
    removeStack.add(queuedRemoval);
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
      { limit: 2, disableIdentityMap: false, refresh: false, filters: false },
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

  it("discards results when the session changes during the database read", async () => {
    const { em, mocks } = createEntityManager(["id"]);
    const repository = new EntityRepository(em, TestEntity);
    mocks.find.mockImplementationOnce(() => {
      mocks.getSessionContext.mockReturnValue({ role: "anonymous" });
      return [createEntity(ID_1)];
    });
    await expect(repository.load(ID_1)).rejects.toThrow(/context changed/i);
  });
});
