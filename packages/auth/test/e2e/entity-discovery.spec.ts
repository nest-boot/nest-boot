import { randomUUID } from "node:crypto";

import {
  EntityCaseNamingStrategy,
  MikroORM,
  UnderscoreNamingStrategy,
} from "@mikro-orm/core";
import { PgliteDriver } from "@mikro-orm/pglite";

import { SystemApiKey } from "../../src/api-key/entities/system-api-key.entity.js";
import { UserApiKey } from "../../src/api-key/entities/user-api-key.entity.js";
import { WorkspaceApiKey } from "../../src/api-key/entities/workspace-api-key.entity.js";
import {
  Account,
  ApiKey,
  createApiKeySchema,
  entities,
  Session,
  SystemAccount,
  User,
  Verification,
  Workspace,
  workspaceEntities,
  WorkspaceInvitation,
  WorkspaceMember,
} from "../../src/index.js";

describe("built-in auth entity discovery", () => {
  it("discovers concrete relations without AuthModule initialization or application entity declarations", async () => {
    const orm = new MikroORM({
      dbName: "auth_entity_relations",
      driver: PgliteDriver,
      entities: [...entities, ...workspaceEntities],
    });
    try {
      for (const [entity, property, target] of [
        [Workspace, "members", WorkspaceMember],
        [WorkspaceMember, "user", User],
        [WorkspaceMember, "workspace", Workspace],
        [WorkspaceInvitation, "inviter", User],
        [WorkspaceInvitation, "workspace", Workspace],
        [Account, "user", User],
        [Session, "user", User],
        [Session, "impersonatedBy", User],
        [ApiKey, "createdByUser", User],
        [ApiKey, "lastModifiedByUser", User],
        [ApiKey, "revokedByUser", User],
        [ApiKey, "createdByWorkspaceMember", WorkspaceMember],
        [ApiKey, "lastModifiedByWorkspaceMember", WorkspaceMember],
        [ApiKey, "revokedByWorkspaceMember", WorkspaceMember],
        [ApiKey, "user", User],
        [ApiKey, "member", WorkspaceMember],
        [ApiKey, "systemAccount", SystemAccount],
      ] as const) {
        expect(
          orm
            .getMetadata<object>(entity)
            .props.find((entry) => entry.name === property)?.targetMeta?.class,
        ).toBe(target);
      }
      const apiKeyMeta = orm.getMetadata(ApiKey);
      expect(apiKeyMeta.inheritanceType).toBe("sti");
      expect(apiKeyMeta.discriminatorColumn).toBe("kind");
      expect(apiKeyMeta.discriminatorMap).toMatchObject({
        user: UserApiKey,
        workspace_member: WorkspaceApiKey,
        system_account: SystemApiKey,
      });
      for (const actorProp of [
        "createdByUser",
        "lastModifiedByUser",
        "revokedByUser",
        "createdByWorkspaceMember",
        "lastModifiedByWorkspaceMember",
        "revokedByWorkspaceMember",
      ] as const) {
        expect(
          (apiKeyMeta.properties as Record<string, unknown>)[actorProp],
        ).toMatchObject({
          hidden: true,
          nullable: true,
          deleteRule: "set null",
          createForeignKeyConstraint: true,
        });
      }
      for (const propName of ["user", "member", "systemAccount"] as const) {
        const prop = apiKeyMeta.properties[propName];
        expect(prop).toMatchObject({
          hidden: true,
          nullable: true,
          deleteRule: "cascade",
          createForeignKeyConstraint: true,
        });
        expect(prop.generated).toBeUndefined();
      }
    } finally {
      await orm.close();
    }
  });

  it("hydrates STI subtypes through the root and cascades owner deletion standalone", async () => {
    const orm = await MikroORM.init({
      driver: PgliteDriver,
      dbName: "memory://",
      entities: [...entities, ...workspaceEntities],
    });
    try {
      for (const role of ["anonymous", "authenticated"]) {
        await orm.em.execute(`create role ${role} nologin`);
      }
      await orm.schema.create();
      const em = orm.em.fork();
      expect(
        await em.execute(
          "select data_type from information_schema.columns where table_schema = 'public' and table_name = 'api_key' and column_name = 'id'",
        ),
      ).toEqual([{ data_type: "uuid" }]);
      expect(
        await em.execute(
          "select column_name, is_generated from information_schema.columns where table_schema = 'public' and table_name = 'api_key' and column_name in ('user_id','member_id','system_account_id','owner_type','owner_id') order by column_name",
        ),
      ).toEqual([
        { column_name: "member_id", is_generated: "NEVER" },
        { column_name: "system_account_id", is_generated: "NEVER" },
        { column_name: "user_id", is_generated: "NEVER" },
      ]);

      await expect(
        em
          .persist(
            em.create(UserApiKey, {
              name: "Missing user owner",
              user: em.getReference(
                User,
                "00000000-0000-4000-8000-000000000999",
              ),
              key: randomUUID(),
            }),
          )
          .flush(),
      ).rejects.toThrow(/foreign key/i);
      em.clear();

      const user = em.create(User, {
        name: "Owner",
        email: "owner@example.test",
        emailVerified: true,
      });
      const key = em.create(UserApiKey, {
        name: "Native hydration",
        user,
        key: "synthetic-test-hash",
      });
      await em.persist([user, key]).flush();
      key.name = "Updated native hydration";
      await em.flush();
      em.clear();
      const reloaded = await em.findOneOrFail(ApiKey, {
        name: "Updated native hydration",
      });
      expect(typeof reloaded.id).toBe("string");
      expect(reloaded.id).toBe(key.id);
      expect(reloaded).toBeInstanceOf(UserApiKey);
      expect(reloaded.key).toBeUndefined();
      await em.populate(reloaded, ["key"]);
      expect(reloaded.key).toBe("synthetic-test-hash");
      expect(reloaded.toObject()).not.toHaveProperty("key");
      expect(JSON.stringify(reloaded)).not.toContain(reloaded.key);
      expect(reloaded.kind).toBe("user");
      expect(reloaded.toObject()).toHaveProperty("kind", "user");
      expect(await em.count(ApiKey, { kind: "user" })).toBe(1);
      expect(await em.count(ApiKey, { kind: "system_account" })).toBe(0);
      expect(reloaded.user?.id).toBe(user.id);
      expect(
        await em.findOne(WorkspaceApiKey, key.id, { refresh: true }),
      ).toBeNull();
      expect(
        await em.findOne(SystemApiKey, key.id, { refresh: true }),
      ).toBeNull();

      await em.nativeDelete(User, user.id);
      expect(await em.count(ApiKey, { id: key.id })).toBe(0);
    } finally {
      await orm.close();
    }
  });

  it("omits disabled owner columns and entities when feature flags are turned off", async () => {
    const orm = await MikroORM.init({
      driver: PgliteDriver,
      dbName: "memory://",
      entities: [
        User,
        Account,
        Session,
        Verification,
        createApiKeySchema({
          user: true,
          workspace: false,
          system: false,
        }),
        UserApiKey,
      ],
    });
    try {
      expect(orm.getMetadata().has(WorkspaceMember)).toBe(false);
      expect(orm.getMetadata().has(Workspace)).toBe(false);
      expect(orm.getMetadata().has(SystemAccount)).toBe(false);

      for (const role of ["anonymous", "authenticated"]) {
        await orm.em.execute(`create role ${role} nologin`);
      }
      await orm.schema.create();
      const em = orm.em.fork();
      expect(
        await em.execute(
          "select column_name from information_schema.columns where table_schema = 'public' and table_name = 'api_key' and column_name in ('kind','user_id','member_id','system_account_id','owner_type','owner_id') order by column_name",
        ),
      ).toEqual([{ column_name: "kind" }, { column_name: "user_id" }]);
      const user = em.create(User, {
        name: "User-only owner",
        email: "user-only@example.test",
        emailVerified: true,
      });
      const key = em.create(UserApiKey, {
        name: "User-only key",
        user,
        key: randomUUID(),
      });
      await em.persist([user, key]).flush();
      await em.nativeDelete(User, user.id);
      expect(await em.count(ApiKey, key.id)).toBe(0);
    } finally {
      await orm.close();
    }
  });

  it.each(["entity-case", "quoted-custom"] as const)(
    "supports custom naming strategies (%s) for direct owner foreign keys without triggers",
    async (strategyKind) => {
      class QuotedCustomNamingStrategy extends UnderscoreNamingStrategy {
        override classToTableName(entityName: string, tableName?: string) {
          return tableName ?? `custom_${super.classToTableName(entityName)}`;
        }

        override discriminatorColumnName(baseName: string) {
          return `col"${baseName}_kind`;
        }

        override joinKeyColumnName(
          entityName: string,
          referencedColumnName?: string,
          composite?: boolean,
          tableName?: string,
        ) {
          return `fk"${super.joinKeyColumnName(entityName, referencedColumnName, composite, tableName)}`;
        }
      }

      const orm = await MikroORM.init({
        driver: PgliteDriver,
        dbName: "memory://",
        namingStrategy:
          strategyKind === "entity-case"
            ? EntityCaseNamingStrategy
            : QuotedCustomNamingStrategy,
        entities: [
          User,
          Account,
          Session,
          Verification,
          createApiKeySchema({
            user: true,
            workspace: false,
            system: false,
          }),
          UserApiKey,
        ],
      });
      try {
        for (const role of ["anonymous", "authenticated"]) {
          await orm.em.execute(`create role ${role} nologin`);
        }
        await orm.schema.create();
        const em = orm.em.fork();
        const user = em.create(User, {
          name: "Custom naming owner",
          email: "custom-naming@example.test",
          emailVerified: true,
        });
        const key = em.create(UserApiKey, {
          name: "Custom naming key",
          user,
          key: randomUUID(),
        });
        await em.persist([user, key]).flush();
        key.name = "Renamed custom naming key";
        await em.flush();
        em.clear();

        await expect(
          em
            .persist(
              em.create(UserApiKey, {
                name: "Invalid owner under custom naming",
                user: em.getReference(
                  User,
                  "00000000-0000-4000-8000-000000000999",
                ),
                key: randomUUID(),
              }),
            )
            .flush(),
        ).rejects.toThrow(/foreign key/i);
        em.clear();

        const loaded = await em.findOneOrFail(ApiKey, key.id);
        expect(loaded.name).toBe("Renamed custom naming key");
        await em.nativeDelete(User, user.id);
        expect(await em.count(ApiKey, key.id)).toBe(0);
      } finally {
        await orm.close();
      }
    },
  );
});
