/* eslint-disable nest-boot/database-no-session-context-mutation -- Exercise native session transitions and transaction restrictions. */
import { randomUUID } from "node:crypto";

import { EntityManager, type ForkOptions, MikroORM, t } from "@mikro-orm/core";
import { Entity, PrimaryKey, Property } from "@mikro-orm/decorators/legacy";
import { PgliteDriver } from "@mikro-orm/pglite";
import { RequestContext } from "@nest-boot/request-context";
import { ModuleRef } from "@nestjs/core";
import type { TestingModule } from "@nestjs/testing";
import { Test } from "@nestjs/testing";

import { DatabaseModule } from "../../src/index.js";

describe("native RLS with PGlite", () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 10);
  const reader = `nb_reader_${suffix}`;
  const anonymous = `nb_anonymous_${suffix}`;
  const table = `nb_rls_${suffix}`;
  let module: TestingModule | undefined;
  let orm: MikroORM<PgliteDriver> | undefined;

  @Entity({
    tableName: table,
    policies: [
      {
        name: "workspace_policy",
        roles: [reader],
        using: (columns) =>
          `${columns.workspace} = current_setting('app.workspace.id', true)`,
        check: (columns) =>
          `${columns.workspace} = current_setting('app.workspace.id', true)`,
      },
    ],
  })
  class Record {
    @PrimaryKey({ type: t.integer })
    id!: number;

    @Property({ type: t.string })
    workspace!: string;

    @Property({ type: t.string })
    value!: string;
  }

  const session = (): ForkOptions["session"] => ({
    role: anonymous,
    variables: {
      "app.workspace.id": RequestContext.get<string>("workspace") ?? "",
    },
  });

  beforeAll(async () => {
    module = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRootAsync({
          driver: PgliteDriver,
          useFactory: () => ({
            driver: PgliteDriver,
            dbName: "memory://",
            entities: [Record],
            session,
          }),
        }),
      ],
    }).compile();
    try {
      await module.init();
      const resolvedOrm = module.get(MikroORM<PgliteDriver>);
      orm = resolvedOrm;
      const connection = resolvedOrm.em.getConnection();
      await connection.execute(`create role "${reader}" nologin`);
      await connection.execute(`create role "${anonymous}" nologin`);
      await connection.execute(
        `grant "${reader}", "${anonymous}" to current_user`,
      );
      await resolvedOrm.schema.create();
      await connection.execute(
        `grant select, insert, update, delete on "${table}" to "${reader}", "${anonymous}"`,
      );
      await resolvedOrm.em.fork().insertMany(Record, [
        { id: 1, workspace: "one", value: "One" },
        { id: 2, workspace: "two", value: "Two" },
      ]);
    } catch (error) {
      try {
        if (orm) {
          const connection = orm.em.getConnection();
          await connection.execute(`drop table if exists "${table}" cascade`);
          await connection.execute(`drop role if exists "${reader}"`);
          await connection.execute(`drop role if exists "${anonymous}"`);
        }
      } finally {
        orm = undefined;
        await module.close();
        module = undefined;
      }
      throw error;
    }
  });

  afterAll(async () => {
    try {
      if (orm) {
        const connection = orm.em.getConnection();
        await connection.execute(`drop table if exists "${table}" cascade`);
        await connection.execute(`drop role if exists "${reader}"`);
        await connection.execute(`drop role if exists "${anonymous}"`);
      }
    } finally {
      await module?.close();
    }
  });

  /**
   * Returns callback result within the test request context.
   * @param workspace - The workspace that scopes this operation.
   * @param callback - Work to execute in the supplied context.
   * @returns Callback result within the test request context.
   */
  async function request<T>(
    workspace: string,
    callback: (em: NonNullable<typeof orm>["em"]) => Promise<T>,
  ) {
    assert(module);
    const activeOrm = orm;
    assert(activeOrm);
    const context = new RequestContext({
      type: "test",
      moduleRef: module.get(ModuleRef),
    });
    context.set("workspace", workspace);
    return await RequestContext.run(
      () => callback(activeOrm.em.getContext()),
      context,
    );
  }

  it("initializes app.workspace.id with an anonymous role before authentication", async () => {
    await request("one", async (em) => {
      expect(RequestContext.get(EntityManager)).toBe(em);
      expect(em.getSessionContext()).toEqual({
        role: anonymous,
        variables: { "app.workspace.id": "one" },
      });
      expect(await em.find(Record, {})).toEqual([]);
      em.setSessionContext({ role: reader });
      expect((await em.find(Record, {})).map((row) => row.id)).toEqual([1]);
    });
  });

  it("keeps concurrent request managers and session values separate", async () => {
    const managers = new Set<EntityManager>();
    const results = await Promise.all(
      ["one", "two", "missing"].map((workspace) =>
        request(workspace, async (em) => {
          managers.add(em);
          em.setSessionContext({ role: reader });
          return (await em.find(Record, {})).map((row) => row.id);
        }),
      ),
    );
    expect(managers.size).toBe(3);
    expect(results).toEqual([[1], [2], []]);
  });

  it("applies the session to ORM writes and context-aware raw queries", async () => {
    await request("one", async (em) => {
      em.setSessionContext({ role: reader });
      expect(await em.execute(`select id from "${table}" order by id`)).toEqual(
        [{ id: 1 }],
      );
      await expect(
        em.insert(Record, { id: 3, workspace: "two", value: "Denied" }),
      ).rejects.toThrow(/row.level security/i);
      await em.insert(Record, { id: 3, workspace: "one", value: "Allowed" });
      expect(
        await em.nativeUpdate(Record, { id: 2 }, { value: "Denied" }),
      ).toBe(0);
      expect(await em.nativeDelete(Record, { id: 3 })).toBe(1);
    });
  });

  it("preserves the native low-level connection bypass", async () => {
    await request("one", async (em) => {
      expect(await em.find(Record, {})).toEqual([]);
      expect(
        await em
          .getConnection()
          .execute(`select id from "${table}" order by id`),
      ).toEqual([{ id: 1 }, { id: 2 }]);
    });
  });

  it("rejects changing or clearing a session during a transaction", async () => {
    await request("one", async (em) => {
      em.setSessionContext({ role: reader });
      await em.transactional(async (tx) => {
        expect(() => {
          tx.setSessionContext({ role: anonymous });
        }).toThrow();
        expect(() => {
          tx.clearSessionContext();
        }).toThrow();
        expect((await tx.find(Record, {})).map((row) => row.id)).toEqual([1]);
      });
    });
  });

  it("cleans connection state after rollback and after a cleared session", async () => {
    await request("one", async (em) => {
      em.setSessionContext({ role: reader });
      await expect(
        em.transactional(async (tx) => {
          await tx.nativeDelete(Record, 1);
          throw new Error("rollback");
        }),
      ).rejects.toThrow("rollback");
      em.clearSessionContext();
      expect(await em.count(Record)).toBe(2);
    });
    await request("two", async (em) => {
      expect(await em.count(Record)).toBe(0);
      em.setSessionContext({ role: reader });
      expect((await em.find(Record, {})).map((row) => row.id)).toEqual([2]);
    });
  });

  it("separates result cache entries by session context", async () => {
    for (const [workspace, id] of [
      ["one", 1],
      ["two", 2],
    ] as const) {
      await request(workspace, async (em) => {
        em.setSessionContext({ role: reader });
        expect(
          (
            await em.find(Record, {}, { cache: ["shared-rls-key", 10_000] })
          ).map((row) => row.id),
        ).toEqual([id]);
      });
    }
  });

  it("introspects native policies without schema drift", async () => {
    assert(orm);
    expect(await orm.schema.getUpdateSchemaSQL({ wrap: false })).toBe("");
  });

  it("detects policy-only changes through the native schema generator", async () => {
    assert(orm);
    const metadata = orm.getMetadata(Record);
    const original = metadata.policies[0].check;
    metadata.policies[0].check = "false";
    try {
      const sql = await orm.schema.getUpdateSchemaSQL({ wrap: false });
      expect(sql).toContain("drop policy");
      expect(sql).toContain("create policy");
      expect(sql).toContain("with check (false)");
    } finally {
      metadata.policies[0].check = original;
    }
  });
});
