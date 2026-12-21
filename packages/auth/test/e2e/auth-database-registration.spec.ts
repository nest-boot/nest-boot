import { MikroORM, type Ref } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import { type MikroORM as PgliteORM, PgliteDriver } from "@mikro-orm/pglite";
import { BaseEntity, DatabaseModule } from "@nest-boot/database";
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
import { entities, workspaceEntities } from "../../src/core/auth-entities.js";
import { User } from "../../src/core/entities/user.entity.js";
import { WorkspaceManyToOne } from "../../src/workspace/decorators/workspace-many-to-one.decorator.js";
import { Workspace } from "../../src/workspace/entities/workspace.entity.js";
import { mixinWorkspace } from "../../src/workspace/utils/mixin-workspace.util.js";

@Entity()
class Project extends mixinWorkspace(BaseEntity) {}

@Entity()
class Task extends mixinWorkspace(BaseEntity) {
  @WorkspaceManyToOne(() => Project)
  project!: Ref<Project>;
}

it.each([
  { method: "forRoot", type: "uuid" },
  { method: "forRootAsync", type: "bigint" },
  { method: "forRoot", type: "text" },
  { method: "forRootAsync", type: "uuid" },
] as const)(
  "$method merges settings and registers Auth entities and workspace policies with $type keys",
  async ({ method, type }) => {
    const features = {
      admin: { enabled: true },
      workspace: { enabled: true },
      apiKey: {
        user: { enabled: true },
        workspace: { enabled: true },
        system: { enabled: true },
      },
    };
    let id = 9007199254740992n;
    const custom = type !== "uuid";
    const settings = {
      ...(custom
        ? {
            primaryKey: {
              type,
              generate: () =>
                type === "text" ? "ID_" + String(++id) : String(++id),
            },
          }
        : {}),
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
          entities: [Project, Task],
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
      const task = orm.getMetadata(Task);
      expect(task.properties.project.columnTypes).toEqual(["uuid"]);
      expect(task.properties.project.ownColumns).toEqual(["project_id"]);
      expect(
        task.props.find((prop) => prop.mapToPk && prop.hidden),
      ).toMatchObject({
        columnTypes: ["uuid", type],
        fieldNames: ["project_id", "workspace_id"],
      });
      const first = em.create(Workspace, { name: "First" });
      const second = em.create(Workspace, { name: "Second" });
      await em.flush();
      await em.execute(
        "grant select, insert on project, task to authenticated",
      );
      const scoped = (id: string) =>
        orm.em.fork({
          session: {
            role: "authenticated",
            variables: { "app.auth.workspace.id": id },
          },
        });
      const own = scoped(first.id);
      const project = own.create(Project, {});
      await own.flush();
      expect(project.workspace.id).toBe(first.id);
      own.create(Task, { project });
      await own.flush();
      expect(await own.count(Task)).toBe(1);
      expect(await scoped(second.id).count(Task)).toBe(0);
      expect(await scoped("").count(Task)).toBe(0);
      await expect(
        own.execute("insert into project (id,workspace_id) values (?,?)", [
          crypto.randomUUID(),
          second.id,
        ]),
      ).rejects.toThrow(/row.level security/i);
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
      expect(user.id).toMatch(
        custom ? (type === "text" ? /^ID_\d+$/ : /^\d+$/) : /^[a-f\d-]{36}$/,
      );
      expect(orm.getMetadata(User).properties.id.columnTypes).toEqual([type]);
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
