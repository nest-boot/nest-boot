import { EntityManager } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { NotFoundException } from "@nestjs/common";

import { BaseEntity } from "../entities/base.entity.js";
import { EntityRepository } from "../repositories/entity.repository.js";
import { mixinLoadBy } from "./mixin-load-by.util.js";

const ID_1 = "01945000-0000-7000-8000-000000000001";
const ID_2 = "01945000-0000-7000-8000-000000000002";

class TestUser extends BaseEntity {
  email!: string;
  username?: string | null;
  verifiedAt?: Date | null;
}

class SecondUser extends BaseEntity {
  email!: string;
}

class LegacyRecord {
  id!: number;
  email!: string;
}

/**
 * Creates a TestUser fixture instance.
 * @param id - UUID identifier.
 * @param data - Additional fields to assign.
 * @returns Constructed TestUser instance.
 */
function createUser(id: string, data: Partial<TestUser> = {}) {
  return Object.assign(new TestUser(), { id, ...data });
}

/**
 * Creates a mocked SqlEntityManager and spies for mixinLoadBy unit tests.
 * @param mappedProperties - Mapped property names exposed on EntityMetadata.
 * @returns Mocked EntityManager and spies.
 */
function createEntityManager(
  mappedProperties: string[] = ["id", "email", "username", "verifiedAt"],
) {
  const getContext = vi.fn();
  const removeStack = new Set<unknown>();
  const properties = Object.fromEntries(
    mappedProperties.map((name) => [name, { name }]),
  );
  const findMetadata = vi.fn(() => ({
    primaryKeys: ["id"],
    properties,
    relations: [],
  }));
  const em = {
    find: vi.fn(),
    findOne: vi.fn(),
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
    findMetadata,
    removeStack,
    mocks: em,
  };
}

describe("mixinLoadBy", () => {
  it("validates base class and property name arguments", () => {
    class PlainBase {}

    expect(() => mixinLoadBy(PlainBase as never, "email" as never)).toThrow(
      new TypeError(
        "mixinLoadBy requires a base class extending EntityRepository.",
      ),
    );
    expect(() => mixinLoadBy(EntityRepository<TestUser>, "" as never)).toThrow(
      new TypeError("mixinLoadBy requires a valid property name."),
    );
    expect(() =>
      mixinLoadBy(EntityRepository<TestUser>, " email " as never),
    ).toThrow(new TypeError("mixinLoadBy requires a valid property name."));
    expect(() =>
      mixinLoadBy(EntityRepository<TestUser>, "__proto__" as never),
    ).toThrow(new TypeError("mixinLoadBy requires a valid property name."));
    expect(() =>
      mixinLoadBy(EntityRepository<TestUser>, "id" as never),
    ).toThrow(
      new TypeError(
        'mixinLoadBy does not accept "id"; use EntityRepository.load() and loadOrFail() instead.',
      ),
    );

    const EmailBase = mixinLoadBy(EntityRepository<TestUser>, "email");
    expect(() => mixinLoadBy(EmailBase, "email")).toThrow(
      new TypeError(
        'mixinLoadBy cannot overwrite existing repository method "loadByEmail".',
      ),
    );
  });

  it("caches generated repository classes per (base, property) and isolates DataLoaders per instance", async () => {
    const firstClass = mixinLoadBy(EntityRepository<TestUser>, "email");
    const secondClass = mixinLoadBy(EntityRepository<SecondUser>, "email");

    expect(firstClass).toBe(secondClass);
    expect(firstClass.name).toBe("EntityRepositoryWithLoadByEmail");

    const { em, mocks } = createEntityManager();
    const firstUser = createUser(ID_1, { email: "alice@example.com" });
    const secondUser = Object.assign(new SecondUser(), {
      id: ID_2,
      email: "bob@example.com",
    });
    mocks.find.mockImplementation((entityClass) =>
      entityClass === TestUser ? [firstUser] : [secondUser],
    );

    const firstRepo = new firstClass(em, TestUser);
    const secondRepo = new secondClass(em, SecondUser);

    const [loadedFirst, loadedSecond] = await Promise.all([
      firstRepo.loadByEmail("alice@example.com"),
      secondRepo.loadByEmail("bob@example.com"),
    ]);

    expect(loadedFirst).toBe(firstUser);
    expect(loadedSecond).toBe(secondUser);
    expect(mocks.find).toHaveBeenNthCalledWith(
      1,
      TestUser,
      { email: { $in: ["alice@example.com"] } },
      { populate: ["email"] },
    );
    expect(mocks.find).toHaveBeenNthCalledWith(
      2,
      SecondUser,
      { email: { $in: ["bob@example.com"] } },
      { populate: ["email"] },
    );
  });

  it("batches concurrent calls, deduplicates repeated scalar and Date keys, and omits limit", async () => {
    const { em, mocks } = createEntityManager();
    const ts = new Date("2026-12-03T12:00:00.000Z");
    const u1 = createUser(ID_1, { email: "a@example.com", verifiedAt: ts });
    const u2 = createUser(ID_2, { email: "b@example.com" });

    mocks.find.mockResolvedValue([u1, u2]);

    const RepoBase = mixinLoadBy(
      mixinLoadBy(EntityRepository<TestUser>, "email"),
      "verifiedAt",
    );
    const repo = new RepoBase(em, TestUser);

    const byEmail = await Promise.all([
      repo.loadByEmail("a@example.com"),
      repo.loadByEmail("b@example.com"),
      repo.loadByEmail("a@example.com"),
      repo.loadByEmail("missing@example.com"),
    ]);

    expect(byEmail).toEqual([u1, u2, u1, null]);
    expect(mocks.find).toHaveBeenCalledExactlyOnceWith(
      TestUser,
      {
        email: {
          $in: ["a@example.com", "b@example.com", "missing@example.com"],
        },
      },
      { populate: ["email"] },
    );

    mocks.find.mockClear();
    mocks.find.mockResolvedValue([u1]);

    const tsCopy = new Date(ts.getTime());
    const byDate = await Promise.all([
      repo.loadByVerifiedAt(ts),
      repo.loadByVerifiedAt(tsCopy),
    ]);

    expect(byDate).toEqual([u1, u1]);
    expect(mocks.find).toHaveBeenCalledTimes(1);
    expect(mocks.find.mock.calls[0][1]).toEqual({
      verifiedAt: { $in: [ts] },
    });
  });

  it("returns null for nullish or non-finite values without querying and rejects operator objects", async () => {
    const { em, mocks } = createEntityManager();
    const RepoBase = mixinLoadBy(
      mixinLoadBy(EntityRepository<TestUser>, "username"),
      "verifiedAt",
    );
    const repo = new RepoBase(em, TestUser);

    await expect(repo.loadByUsername(null as never)).resolves.toBeNull();
    await expect(repo.loadByUsername(undefined as never)).resolves.toBeNull();
    await expect(repo.loadByUsername(Number.NaN as never)).resolves.toBeNull();
    await expect(
      repo.loadByVerifiedAt(new Date("invalid")),
    ).resolves.toBeNull();
    expect(mocks.find).not.toHaveBeenCalled();

    await expect(repo.loadByUsername({ $ne: "" } as never)).rejects.toThrow(
      new TypeError(
        'loadByUsername requires a scalar or Date value for "username".',
      ),
    );
  });

  it("isolates batches per contextual EntityManager and schema, skips removed entities, and detects duplicate rows", async () => {
    const root = createEntityManager();
    const ctxA = createEntityManager();
    const ctxB = createEntityManager();
    let activeCtx = ctxA.em as unknown as EntityManager;
    root.mocks.getContext.mockImplementation(() => activeCtx);

    const tenantAUser = createUser(ID_1, { email: "shared@example.com" });
    const removedAUser = createUser(ID_2, { email: "removed@example.com" });
    ctxA.removeStack.add(removedAUser);
    ctxA.mocks.find.mockResolvedValue([tenantAUser, removedAUser]);

    const tenantBUser = createUser(ID_2, { email: "shared@example.com" });
    ctxB.mocks.find.mockResolvedValue([tenantBUser]);

    const RepoBase = mixinLoadBy(EntityRepository<TestUser>, "email");
    const repo = new RepoBase(root.em, TestUser);

    (ctxA.mocks as { schema?: string }).schema = "tenant_a";
    const batchA1 = repo.loadByEmail("shared@example.com");
    const batchA2 = repo.loadByEmail("removed@example.com");

    activeCtx = ctxB.em;
    (ctxB.mocks as { schema?: string }).schema = "tenant_b";
    const batchB = repo.loadByEmail("shared@example.com");

    await expect(Promise.all([batchA1, batchA2, batchB])).resolves.toEqual([
      tenantAUser,
      null,
      tenantBUser,
    ]);
    expect(ctxA.mocks.find).toHaveBeenCalledWith(
      TestUser,
      { email: { $in: ["shared@example.com", "removed@example.com"] } },
      { schema: "tenant_a", populate: ["email"] },
    );

    const dupCtx = createEntityManager();
    dupCtx.mocks.find.mockResolvedValue([
      createUser(ID_1, { email: "dup@example.com" }),
      createUser(ID_2, { email: "dup@example.com" }),
    ]);
    const dupRepo = new RepoBase(dupCtx.em, TestUser);
    await expect(dupRepo.loadByEmail("dup@example.com")).rejects.toThrow(
      'loadByEmail expected at most one TestUser per "email" value, but found multiple records.',
    );
  });

  it("rejects non-BaseEntity or unmapped properties, supports disableIdentityMap, and implements loadByOrFail", async () => {
    const legacySetup = createEntityManager(["id", "email"]);
    const LegacyRepoBase = mixinLoadBy(EntityRepository, "email" as never);
    const legacyRepo = new LegacyRepoBase(
      legacySetup.em,
      LegacyRecord as never,
    );
    await expect(
      (
        legacyRepo as unknown as {
          loadByEmail: (v: string) => Promise<unknown>;
        }
      ).loadByEmail("a@example.com"),
    ).rejects.toThrow(
      'loadByEmail requires a BaseEntity with a single "id" primary key on LegacyRecord.',
    );

    const unmappedSetup = createEntityManager(["id"]);
    const UserRepoBase = mixinLoadBy(EntityRepository<TestUser>, "email");
    const unmappedRepo = new UserRepoBase(unmappedSetup.em, TestUser);
    await expect(unmappedRepo.loadByEmail("a@example.com")).rejects.toThrow(
      'loadByEmail requires a mapped property "email" on TestUser.',
    );

    const directSetup = createEntityManager();
    (
      directSetup.mocks as { config?: { get: (key: string) => unknown } }
    ).config = {
      get: (key: string) => key === "disableIdentityMap",
    };
    const directUser = createUser(ID_1, { email: "direct@example.com" });
    directSetup.mocks.findOne.mockResolvedValue(directUser);
    const directRepo = new UserRepoBase(directSetup.em, TestUser);
    await expect(directRepo.loadByEmail("direct@example.com")).resolves.toBe(
      directUser,
    );
    expect(directSetup.mocks.find).not.toHaveBeenCalled();
    expect(directSetup.mocks.findOne).toHaveBeenCalledWith(
      TestUser,
      { email: "direct@example.com" },
      { populate: ["email"] },
    );

    const failSetup = createEntityManager();
    failSetup.mocks.find.mockResolvedValue([]);
    const failRepo = new UserRepoBase(failSetup.em, TestUser);

    await expect(
      failRepo.loadByEmailOrFail("missing@example.com"),
    ).rejects.toThrow(new NotFoundException("TestUser not found"));

    const customError = new Error("custom-mixin-fail");
    const failHandler = vi.fn(() => customError);
    await expect(
      failRepo.loadByEmailOrFail("missing@example.com", { failHandler }),
    ).rejects.toBe(customError);
    expect(failHandler).toHaveBeenCalledWith("TestUser", {
      email: "missing@example.com",
    });

    await expect(
      failRepo.loadByEmailOrFail("missing@example.com", {
        failHandler: undefined,
      }),
    ).rejects.toThrow(new NotFoundException("TestUser not found"));

    const globalError = new Error("global-mixin-fail");
    const globalHandler = vi.fn(() => globalError);
    (
      failSetup.mocks as {
        config?: { get: (key: string) => unknown };
      }
    ).config = {
      ...failSetup.mocks.config,
      get: (key: string) =>
        key === "findOneOrFailHandler" ? globalHandler : undefined,
    };
    await expect(
      failRepo.loadByEmailOrFail("missing@example.com"),
    ).rejects.toBe(globalError);
    expect(globalHandler).toHaveBeenCalledWith("TestUser", {
      email: "missing@example.com",
    });
  });
});
