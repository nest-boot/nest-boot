import { randomUUID } from "node:crypto";

import { EntityManager, MikroORM } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { DatabaseModule, MIKRO_ORM_MODULE_OPTIONS } from "@nest-boot/database";
import { RequestContext } from "@nest-boot/request-context";
import { Test } from "@nestjs/testing";

import { User } from "../../src/core/entities/user.entity.js";
import { UserRepository } from "../../src/core/repositories/user.repository.js";

/** The lookup contract must also hold on PostgreSQL with a single available connection. */
describe.runIf(/^postgres(?:ql)?:/i.test(process.env.DATABASE_URL ?? ""))(
  "invitation identity lookup on PostgreSQL",
  () => {
    const suffix = randomUUID().replaceAll("-", "");
    const schema = `nb_auth_lookup_${suffix}`;
    const role = `nb_lookup_${suffix}`;
    const table = `"${schema}"."user"`;
    const hiddenId = randomUUID();
    let orm: MikroORM;
    beforeAll(async () => {
      const configModuleRef = await Test.createTestingModule({
        imports: [
          DatabaseModule.forRoot({
            entities: [User],
            entitiesTs: [],
            preferTs: false,
            schema,
            pool: { min: 0, max: 1 },
          }),
        ],
      }).compile();
      const options = configModuleRef.get<Record<string, unknown>>(
        MIKRO_ORM_MODULE_OPTIONS,
      );
      await configModuleRef.close();
      orm = await MikroORM.init({
        ...options,
        schema,
        entitiesTs: [],
        preferTs: false,
        pool: { min: 0, max: 1 },
        driverOptions: {
          ...(options.driverOptions as Record<string, unknown> | undefined),
          connectionTimeoutMillis: 1000,
        },
        entities: [User],
        context: () =>
          RequestContext.isActive()
            ? RequestContext.get(EntityManager)
            : undefined,
      });
      const connection = orm.em.getConnection();
      await connection.execute(`create role "${role}" nologin noinherit`);
      await connection.execute(`create schema "${schema}"`);
      await connection.execute(
        `create table ${table} (id uuid primary key, workspace text not null, email text not null)`,
      );
      await connection.execute(
        `insert into ${table} values (?, 'one', 'one@example.com'), (?, 'two', 'two@example.com')`,
        [randomUUID(), hiddenId],
      );
      await connection.execute(
        `alter table ${table} enable row level security`,
      );
      await connection.execute(
        `create policy lookup_workspace on ${table} to "${role}" using (workspace = current_setting('app.auth.workspace.id', true))`,
      );
      await connection.execute(
        `grant usage on schema "${schema}" to "${role}"`,
      );
      await connection.execute(`grant select on ${table} to "${role}"`);
    });
    afterAll(async () => {
      if (!orm) {
        return;
      }
      try {
        await orm.em
          .getConnection()
          .execute(`drop schema if exists "${schema}" cascade`);
        await orm.em.getConnection().execute(`drop role if exists "${role}"`);
      } finally {
        await orm.close(true);
      }
    });
    it("reads invitation identity without changing an explicitly scoped repository outside a transaction", async () => {
      const em = orm.em.fork({
        session: { role, variables: { "app.auth.workspace.id": "one" } },
      });
      const repository = new UserRepository(em as SqlEntityManager, User);
      await expect(
        repository.findIdForWorkspaceInvitation("two@example.com"),
      ).resolves.toBe(hiddenId);
      await expect(
        repository.findOne(
          { email: "two@example.com" },
          { fields: ["id"], filters: false },
        ),
      ).resolves.toBeNull();
    });
    it.each([false, true])(
      "restores the caller role and reuses its physical connection (failure=%s)",
      async (failure) => {
        const em = orm.em.fork({
          session: { role, variables: { "app.auth.workspace.id": "one" } },
        });
        await RequestContext.run(
          async () => {
            RequestContext.set(EntityManager, em);
            await em.transactional(async (transaction) => {
              const connection = transaction.getConnection();
              const ctx = transaction.getTransactionContext();
              const before = await connection.execute(
                "select current_user as role, pg_backend_pid() as pid",
                [],
                "all",
                ctx,
              );
              expect(before[0].role).toBe(role);
              expect(
                await connection.execute(
                  `select id from ${table} where email = 'two@example.com'`,
                  [],
                  "all",
                  ctx,
                ),
              ).toEqual([]);
              const repository = new UserRepository(
                transaction as SqlEntityManager,
                User,
              );
              // PostgreSQL rejects a zero byte in a text parameter inside the savepoint.
              const email = failure ? "two\0@example.com" : " TWO@EXAMPLE.COM ";
              const lookup = repository.findIdForWorkspaceInvitation(email);
              if (failure) {
                await expect(lookup).rejects.toThrow();
              } else {
                // The caller holds the pool's only connection for this transaction.
                expect(await lookup).toBe(hiddenId);
              }
              expect(
                await connection.execute(
                  "select current_user as role, pg_backend_pid() as pid",
                  [],
                  "all",
                  ctx,
                ),
              ).toEqual(before);
              expect(
                await connection.execute(
                  `select id from ${table} where email = 'two@example.com'`,
                  [],
                  "all",
                  ctx,
                ),
              ).toEqual([]);
            });
          },
          { type: "test" },
        );
      },
    );
  },
);
