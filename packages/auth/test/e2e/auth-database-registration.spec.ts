import { MikroORM } from "@mikro-orm/core";
import { type MikroORM as PgliteORM, PgliteDriver } from "@mikro-orm/pglite";
import { DatabaseModule } from "@nest-boot/database";
import { HashService } from "@nest-boot/hash";
import { Mailer } from "@nest-boot/mailer";
import { Test } from "@nestjs/testing";

import { ApiKey } from "../../src/api-key/entities/api-key.entity.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "../../src/auth.constants.js";
import { AuthModule } from "../../src/auth.module.js";
import { entities, workspaceEntities } from "../../src/core/auth-entities.js";
import { User } from "../../src/core/entities/user.entity.js";

it.each([false, true])(
  "registers every concrete auth entity without a CLI config (async: %s)",
  async (asyncOptions) => {
    const features = {
      admin: true,
      workspace: true,
      apiKey: { system: true, user: true, workspace: true },
    };
    const options = {
      secret:
        "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_",
      baseURL: "http://localhost:3000",
    };
    const credentials = Symbol("credentials");
    const factory = vi.fn((value: typeof options) => Promise.resolve(value));
    const app = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [],
        }),
        asyncOptions
          ? AuthModule.forRootAsync({
              features,
              imports: [
                {
                  module: class CredentialsModule {},
                  providers: [{ provide: credentials, useValue: options }],
                  exports: [credentials],
                },
              ],
              inject: [credentials],
              useFactory: factory,
            })
          : AuthModule.forRoot({ features, ...options }),
      ],
    })
      .overrideProvider(HashService)
      .useValue({ hash: vi.fn(), verify: vi.fn() })
      .overrideProvider(Mailer)
      .useValue({ close: vi.fn(), sendMail: vi.fn() })
      .compile();
    try {
      const orm = app.get<PgliteORM>(MikroORM);
      for (const entity of [...entities, ...workspaceEntities]) {
        if (typeof entity !== "function" && entity.meta.abstract) {
          continue;
        }
        expect(
          orm
            .getMetadata()
            .has<object>(typeof entity === "function" ? entity : entity.class),
        ).toBe(true);
      }
      if (asyncOptions) {
        expect(factory).toHaveBeenCalledExactlyOnceWith(options);
        expect(app.get(BASE_MODULE_OPTIONS_TOKEN)).toBe(options);
      }
      await orm.em.execute("create role authenticated nologin");
      await orm.em.execute("create role anonymous nologin");
      await orm.schema.create();
      const em = orm.em.fork();
      const key = orm.getMetadata(ApiKey);
      expect(key.properties.owner.polymorphic).toBe(true);
      expect(key.checks.map(({ name }) => name)).toContain(
        "api_key_owner_type_check",
      );
      expect(
        await em.execute(
          "select policyname from pg_policies where schemaname = 'public' and tablename = 'api_key'",
        ),
      ).toEqual([{ policyname: "api_key_all_policy" }]);
      expect(
        await em.execute(
          "select conname, confdeltype from pg_constraint where conrelid = 'api_key'::regclass and contype = 'f' order by conname",
        ),
      ).toEqual([
        {
          conname: "api_key_created_by_user_id_foreign",
          confdeltype: "n",
        },
        {
          conname: "api_key_created_by_workspace_member_id_foreign",
          confdeltype: "n",
        },
        {
          conname: "api_key_last_modified_by_user_id_foreign",
          confdeltype: "n",
        },
        {
          conname: "api_key_last_modified_by_workspace_member_id_foreign",
          confdeltype: "n",
        },
        {
          conname: "api_key_owner_system_account_id_foreign",
          confdeltype: "c",
        },
        { conname: "api_key_owner_user_id_foreign", confdeltype: "c" },
        {
          conname: "api_key_owner_workspace_member_id_foreign",
          confdeltype: "c",
        },
        {
          conname: "api_key_revoked_by_user_id_foreign",
          confdeltype: "n",
        },
        {
          conname: "api_key_revoked_by_workspace_member_id_foreign",
          confdeltype: "n",
        },
      ]);
      const user = em.create(User, {
        name: "Alice",
        email: "alice@example.com",
        emailVerified: false,
      });
      const userKey = em.create(ApiKey, {
        name: "Alice key",
        owner: user,
        createdByUser: user,
        key: "alice-key-hash",
      });
      em.persist([user, userKey]);
      await em.flush();
      expect(await em.count(User)).toBe(1);
      expect(await em.count(ApiKey)).toBe(1);
      await em.nativeDelete(User, user.id);
      expect(await em.count(ApiKey)).toBe(0);
    } finally {
      await app.close();
    }
  },
);
