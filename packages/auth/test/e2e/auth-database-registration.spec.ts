import { MikroORM } from "@mikro-orm/core";
import { type MikroORM as PgliteORM, PgliteDriver } from "@mikro-orm/pglite";
import { DatabaseModule } from "@nest-boot/database";
import { HashService } from "@nest-boot/hash";
import { Mailer } from "@nest-boot/mailer";
import { ModulesContainer } from "@nestjs/core";
import { Test } from "@nestjs/testing";

import { ApiKey } from "../../src/api-key/entities/api-key.entity.js";
import {
  BASE_MODULE_OPTIONS_TOKEN,
  RAW_OPTIONS_TOKEN,
} from "../../src/auth.constants.js";
import { AuthModule } from "../../src/auth.module.js";
import { entities } from "../../src/core/auth-entities.js";
import { workspaceEntities } from "../../src/core/auth-entities.js";
import { User } from "../../src/core/entities/user.entity.js";

it.each(["forRoot", "forRootAsync"] as const)(
  "%s merges settings and features in one AuthOptionsModule and registers all auth entities without a CLI config",
  async (method) => {
    const features = {
      admin: { enabled: true },
      workspace: { enabled: true },
      apiKey: {
        user: { enabled: true },
        workspace: { enabled: true },
        system: { enabled: true },
      },
    };
    const settings = {
      secret:
        "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_",
      baseURL: "http://localhost:3000",
    };
    const factory = vi.fn(() => Promise.resolve(settings));
    const app = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [],
        }),
        method === "forRootAsync"
          ? AuthModule.forRootAsync({ features, useFactory: factory })
          : AuthModule.forRoot({ features, ...settings }),
      ],
    })
      .overrideProvider(HashService)
      .useValue({ hash: vi.fn(), verify: vi.fn() })
      .overrideProvider(Mailer)
      .useValue({ close: vi.fn(), sendMail: vi.fn() })
      .compile();
    try {
      const optionsModules = [...app.get(ModulesContainer).values()].filter(
        ({ providers }) =>
          providers.has(RAW_OPTIONS_TOKEN) ||
          providers.has(BASE_MODULE_OPTIONS_TOKEN),
      );
      expect(optionsModules.map(({ metatype }) => metatype.name)).toEqual([
        "AuthOptionsModule",
      ]);
      expect(app.get(BASE_MODULE_OPTIONS_TOKEN)).toEqual({
        ...settings,
        features,
      });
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
      expect(factory).toHaveBeenCalledTimes(method === "forRootAsync" ? 1 : 0);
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
