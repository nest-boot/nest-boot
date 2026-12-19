import { type EntityManager, ReferenceKind } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { NotFoundException } from "@nestjs/common";

import { BaseEntity } from "../entities/base.entity.js";
import { EntityRepository } from "./entity.repository.js";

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
 * Creates a mocked SqlEntityManager and spies for loadBy unit tests.
 * @param mappedProperties - Mapped property names exposed on EntityMetadata.
 * @returns Mocked EntityManager and spies.
 */
function createEntityManager(
  mappedProperties: string[] = ["id", "email", "username", "verifiedAt"],
) {
  const getContext = vi.fn();
  const removeStack = new Set<unknown>();
  const properties = Object.fromEntries(
    mappedProperties.map((name) => [
      name,
      { name, kind: ReferenceKind.SCALAR },
    ]),
  );
  const findMetadata = vi.fn(() => ({
    primaryKeys: ["id"],
    properties,
    relations: [],
  }));
  const em = {
    find: vi.fn(),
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

describe("EntityRepository.loadBy", () => {
  it("isolates loaders across repository instances", async () => {
    const { em, mocks } = createEntityManager();
    const firstUser = createUser(ID_1, { email: "alice@example.com" });
    const secondUser = Object.assign(new SecondUser(), {
      id: ID_2,
      email: "bob@example.com",
    });
    mocks.find.mockImplementation((entityClass) =>
      entityClass === TestUser ? [firstUser] : [secondUser],
    );

    const firstRepo = new EntityRepository(em, TestUser);
    const secondRepo = new EntityRepository(em, SecondUser);

    const [loadedFirst, loadedSecond] = await Promise.all([
      firstRepo.loadBy("email", "alice@example.com"),
      secondRepo.loadBy("email", "bob@example.com"),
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

  it("restores input order and deduplicates repeated scalar and Date keys", async () => {
    const { em, mocks } = createEntityManager();
    const ts = new Date("2026-12-03T12:00:00.000Z");
    const u1 = createUser(ID_1, { email: "a@example.com", verifiedAt: ts });
    const u2 = createUser(ID_2, { email: "b@example.com" });

    mocks.find.mockResolvedValue([u2, u1]);

    const repo = new EntityRepository(em, TestUser);

    const byEmail = await Promise.all([
      repo.loadBy("email", "a@example.com"),
      repo.loadBy("email", "b@example.com"),
      repo.loadBy("email", "a@example.com"),
      repo.loadBy("email", "missing@example.com"),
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
      repo.loadBy("verifiedAt", ts),
      repo.loadBy("verifiedAt", tsCopy),
    ]);

    expect(byDate).toEqual([u1, u1]);
    expect(mocks.find).toHaveBeenCalledTimes(1);
    expect(mocks.find.mock.calls[0][1]).toEqual({
      verifiedAt: { $in: [ts] },
    });
  });

  it("returns null for nullish or non-finite values without querying and rejects operator objects", async () => {
    const { em, mocks } = createEntityManager();
    const repo = new EntityRepository(em, TestUser);

    await expect(repo.loadBy("username", null as never)).resolves.toBeNull();
    await expect(
      repo.loadBy("username", undefined as never),
    ).resolves.toBeNull();
    await expect(
      repo.loadBy("username", Number.NaN as never),
    ).resolves.toBeNull();
    await expect(
      repo.loadBy("verifiedAt", new Date("invalid")),
    ).resolves.toBeNull();
    expect(mocks.find).not.toHaveBeenCalled();

    await expect(repo.loadBy("username", { $ne: "" } as never)).rejects.toThrow(
      new TypeError('loadBy requires a scalar or Date value for "username".'),
    );
  });

  it("isolates batches per contextual EntityManager and schema and skips removed entities", async () => {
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

    const repo = new EntityRepository(root.em, TestUser);

    (ctxA.mocks as { schema?: string }).schema = "tenant_a";
    const batchA1 = repo.loadBy("email", "shared@example.com");
    const batchA2 = repo.loadBy("email", "removed@example.com");

    activeCtx = ctxB.em;
    (ctxB.mocks as { schema?: string }).schema = "tenant_b";
    const batchB = repo.loadBy("email", "shared@example.com");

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
  });

  it.each([true, false])(
    "rejects ambiguous matches with disableIdentityMap=%s",
    async (disabled) => {
      const dupCtx = createEntityManager();
      dupCtx.mocks.config.get.mockImplementation(
        (key) => key === "disableIdentityMap" && disabled,
      );
      dupCtx.mocks.find.mockResolvedValue([
        createUser(ID_1, { email: "dup@example.com" }),
        createUser(ID_2, { email: "dup@example.com" }),
      ]);
      const dupRepo = new EntityRepository(dupCtx.em, TestUser);
      await expect(dupRepo.loadBy("email", "dup@example.com")).rejects.toThrow(
        'loadBy expected at most one TestUser per "email" value, but found multiple records.',
      );
    },
  );

  it("rejects unmapped properties before querying", async () => {
    const unmappedSetup = createEntityManager(["id"]);
    const unmappedRepo = new EntityRepository(unmappedSetup.em, TestUser);
    await expect(unmappedRepo.loadBy("email", "a@example.com")).rejects.toThrow(
      'loadBy requires a mapped scalar property "email" on TestUser.',
    );
  });

  it("loads directly when the identity map is disabled", async () => {
    const { em, mocks } = createEntityManager();
    mocks.config.get.mockImplementation((key) => key === "disableIdentityMap");
    const user = createUser(ID_1, { email: "direct@example.com" });
    mocks.find.mockResolvedValue([user]);
    const repo = new EntityRepository(em, TestUser);
    const read = repo.loadBy("email", user.email);
    expect(mocks.find).toHaveBeenCalledExactlyOnceWith(
      TestUser,
      { email: { $in: [user.email] } },
      { populate: ["email"] },
    );
    await expect(read).resolves.toBe(user);
  });

  it("honors the custom and default failure handlers", async () => {
    const failSetup = createEntityManager();
    failSetup.mocks.find.mockResolvedValue([]);
    const failRepo = new EntityRepository(failSetup.em, TestUser);

    await expect(
      failRepo.loadByOrFail("email", "missing@example.com"),
    ).rejects.toThrow(new NotFoundException("TestUser not found"));

    const customError = new Error("custom-load-by-fail");
    const failHandler = vi.fn(() => customError);
    await expect(
      failRepo.loadByOrFail("email", "missing@example.com", { failHandler }),
    ).rejects.toBe(customError);
    expect(failHandler).toHaveBeenCalledWith("TestUser", {
      email: "missing@example.com",
    });

    await expect(
      failRepo.loadByOrFail("email", "missing@example.com", {
        failHandler: undefined,
      }),
    ).rejects.toThrow(new NotFoundException("TestUser not found"));

    const globalError = new Error("global-load-by-fail");
    const globalHandler = vi.fn(() => globalError);
    failSetup.mocks.config.get.mockImplementation((key) =>
      key === "findOneOrFailHandler" ? globalHandler : undefined,
    );
    await expect(
      failRepo.loadByOrFail("email", "missing@example.com"),
    ).rejects.toBe(globalError);
    expect(globalHandler).toHaveBeenCalledWith("TestUser", {
      email: "missing@example.com",
    });
  });
});
