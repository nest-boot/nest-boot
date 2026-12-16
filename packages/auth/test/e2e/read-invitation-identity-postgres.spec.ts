import { randomUUID } from "node:crypto";

import { DriverException, EntityManager } from "@mikro-orm/core";
import { DatabaseModule } from "@nest-boot/database";
import { RequestContext } from "@nest-boot/request-context";
import { ModuleRef } from "@nestjs/core";
import { Test, type TestingModule } from "@nestjs/testing";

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
    let app: TestingModule;
    let em: EntityManager;
    let repository: UserRepository;
    beforeAll(async () => {
      app = await Test.createTestingModule({
        imports: [
          DatabaseModule.forRoot({
            entities: [],
            schema,
            pool: { min: 0, max: 1 },
            driverOptions: { connectionTimeoutMillis: 1000 },
            session: () => ({
              role,
              variables: { "app.auth.workspace.id": "one" },
            }),
          }),
        ],
        providers: [UserRepository],
      }).compile();
      await app.init();
      em = app.get(EntityManager);
      repository = app.get(UserRepository);
      const connection = em.getConnection();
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
      if (!app) {
        return;
      }
      try {
        const connection = app.get(EntityManager).getConnection();
        await connection.execute(`drop schema if exists "${schema}" cascade`);
        await connection.execute(`drop role if exists "${role}"`);
      } finally {
        await app.close();
      }
    });
    it.each([false, true])(
      "restores the caller role and reuses its physical connection (failure=%s)",
      async (failure) => {
        await RequestContext.run(
          async () => {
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
              // PostgreSQL rejects a zero byte in a text parameter inside the savepoint.
              const email = failure ? "two\0@example.com" : " TWO@EXAMPLE.COM ";
              const lookup = repository.findIdForWorkspaceInvitation(email);
              if (failure) {
                await expect(lookup).rejects.toBeInstanceOf(DriverException);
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
                await repository.findOne(hiddenId, {
                  fields: ["id"],
                  filters: false,
                }),
              ).toBeNull();
            });
          },
          { type: "test", moduleRef: app.get(ModuleRef) },
        );
      },
    );
  },
);
