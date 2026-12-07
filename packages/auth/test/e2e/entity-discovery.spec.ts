import { randomUUID } from "node:crypto";

import {
  EntityCaseNamingStrategy,
  MikroORM,
  UnderscoreNamingStrategy,
} from "@mikro-orm/core";
import { PgliteDriver } from "@mikro-orm/pglite";

import {
  Account,
  ApiKey,
  createBaseApiKeySchema,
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
        [ApiKey, "ownerUser", User],
        [ApiKey, "ownerWorkspaceMember", WorkspaceMember],
        [ApiKey, "ownerSystemAccount", SystemAccount],
      ] as const) {
        expect(
          orm
            .getMetadata<object>(entity)
            .props.find((entry) => entry.name === property)?.targetMeta?.class,
        ).toBe(target);
      }
      const apiKeyMeta = orm.getMetadata(ApiKey);
      const owner = apiKeyMeta.properties.owner;
      expect(owner.polymorphic).toBe(true);
      expect(owner.polymorphTargets?.map((meta) => meta.class)).toEqual(
        expect.arrayContaining([User, WorkspaceMember, SystemAccount]),
      );
      expect(owner.createForeignKeyConstraint).toBe(false);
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
      for (const [propName, discriminator] of [
        ["ownerUser", "user"],
        ["ownerWorkspaceMember", "workspace_member"],
        ["ownerSystemAccount", "system_account"],
      ] as const) {
        expect(
          (apiKeyMeta.properties as Record<string, unknown>)[propName],
        ).toMatchObject({
          hidden: true,
          nullable: true,
          deleteRule: "cascade",
          createForeignKeyConstraint: true,
          generated: `(case when "owner_type" = '${discriminator}' then "owner_id" else null end) stored`,
        });
      }
    } finally {
      await orm.close();
    }
  });

  it("hydrates API-key IDs, omits generated columns on INSERT/UPDATE, and enforces cascading foreign keys standalone", async () => {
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
          "select column_name, is_generated from information_schema.columns where table_schema = 'public' and table_name = 'api_key' and column_name like 'owner_%_id' order by column_name",
        ),
      ).toEqual([
        { column_name: "owner_system_account_id", is_generated: "ALWAYS" },
        { column_name: "owner_user_id", is_generated: "ALWAYS" },
        { column_name: "owner_workspace_member_id", is_generated: "ALWAYS" },
      ]);

      await expect(
        em
          .persist(
            em.create(ApiKey, {
              name: "Missing user owner",
              owner: em.getReference(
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
      const key = em.create(ApiKey, {
        name: "Native hydration",
        owner: user,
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
        createBaseApiKeySchema({
          user: true,
          workspace: false,
          system: false,
        }),
        ApiKey,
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
          "select column_name from information_schema.columns where table_schema = 'public' and table_name = 'api_key' and column_name like 'owner_%' order by column_name",
        ),
      ).toEqual([
        { column_name: "owner_id" },
        { column_name: "owner_type" },
        { column_name: "owner_user_id" },
      ]);
      const user = em.create(User, {
        name: "User-only owner",
        email: "user-only@example.test",
        emailVerified: true,
      });
      const key = em.create(ApiKey, {
        name: "User-only key",
        owner: user,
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
    "supports custom naming strategies (%s) for generated owner foreign keys without triggers",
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
          createBaseApiKeySchema({
            user: true,
            workspace: false,
            system: false,
          }),
          ApiKey,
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
        const key = em.create(ApiKey, {
          name: "Custom naming key",
          owner: user,
          key: randomUUID(),
        });
        await em.persist([user, key]).flush();
        key.name = "Renamed custom naming key";
        await em.flush();
        em.clear();

        await expect(
          em
            .persist(
              em.create(ApiKey, {
                name: "Invalid owner under custom naming",
                owner: em.getReference(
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
