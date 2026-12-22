import { randomUUID } from "node:crypto";

import { MikroORM, type Opt, type Ref, t } from "@mikro-orm/core";
import { Entity, ManyToOne, PrimaryKey } from "@mikro-orm/decorators/legacy";
import { PgliteDriver, PgliteSchemaGenerator } from "@mikro-orm/pglite";
import { PostgreSqlDriver } from "@mikro-orm/postgresql";
import type { MikroORM as SqlORM } from "@mikro-orm/sql";
import { Test } from "@nestjs/testing";

import { DatabaseModule } from "../../src/database.module.js";
import { TenantManyToOne } from "../../src/decorators/tenant-many-to-one.decorator.js";
import { BaseEntity } from "../../src/entities/base.entity.js";
import { mixinTenant } from "../../src/utils/mixin-tenant.util.js";

@Entity({ abstract: true })
abstract class LegacyEntity extends BaseEntity {
  @PrimaryKey({
    type: new t.bigint("string"),
    autoincrement: false,
    onCreate: () => "9007199254740993",
  })
  declare id: Opt<string>;
}

@Entity()
class Organization extends LegacyEntity {}

const Scoped = mixinTenant(BaseEntity, {
  property: {
    name: "org",
    entity: () => Organization,
    comment: "Organization",
  },
});

@Entity()
class Department extends Scoped {}

@Entity()
class Task extends Scoped {
  @TenantManyToOne(() => Department, {
    tenantFieldName: "org_id",
    comment: "Department",
  })
  department!: Ref<Department>;

  @TenantManyToOne(() => Department, {
    tenantFieldName: "org_id",
    fieldName: "backup_id",
    nullable: true,
    comment: "Backup",
  })
  alternate: Ref<Department> | null = null;

  @ManyToOne(() => Department, {
    nullable: true,
    hidden: true,
    mapToPk: true,
    joinColumns: ["external_id", "external_org_id"],
    referencedColumnNames: ["id", "org_id"],
    comment: "Independent key",
  })
  declare external: never;
}

class DerivedPgliteDriver extends PgliteDriver {}

const postgres = process.env.DATABASE_URL;

describe.each([
  { driver: PgliteDriver },
  { driver: DerivedPgliteDriver },
  { driver: PostgreSqlDriver },
])("$driver.name shared columns", ({ driver }) => {
  it.skipIf(
    driver === PostgreSqlDriver && !/^postgres(ql)?:/.test(postgres ?? ""),
  )(
    "keeps single-column defaults and comments in the DDL and snapshot",
    async () => {
      const schema = "scoped_" + randomUUID().replaceAll("-", "");
      const app = await Test.createTestingModule({
        imports: [
          DatabaseModule.forRoot({
            schema,
            ...(driver !== PostgreSqlDriver
              ? { driver, dbName: "memory://" }
              : { driver, clientUrl: postgres }),
          }),
          DatabaseModule.forFeature({
            entities: [Task, Department, Organization],
          }),
        ],
      }).compile();
      try {
        const orm = app.get<SqlORM>(MikroORM);
        try {
          await orm.em.execute(`do $$ begin create role authenticated nologin;
          exception when duplicate_object or unique_violation then null; end $$;`);
          await orm.schema.create();
          expect(
            await orm.em.execute(
              "select pg_get_serial_sequence(?, 'id') as sequence",
              [schema + ".organization"],
            ),
          ).toEqual([{ sequence: null }]);
          expect(orm.schema instanceof PgliteSchemaGenerator).toBe(
            driver !== PostgreSqlDriver,
          );
          const table = orm.schema.getTargetSchema().getTable(schema + ".task");
          assert.isDefined(table);
          expect(table.getColumn("org_id")).toMatchObject({
            comment: "Organization",
            default: expect.stringContaining("::bigint"),
            nullable: false,
          });
          expect(table.getColumn("department_id")).toMatchObject({
            comment: "Department",
            nullable: false,
          });
          expect(table.getColumn("backup_id")).toMatchObject({
            comment: "Backup",
            nullable: true,
          });
          expect(table.getColumn("external_org_id")?.comment).toBe(
            "Independent key",
          );
          expect(
            await orm.em.execute(
              `select attname, col_description(attrelid, attnum) as description, atthasdef
           from pg_attribute where attrelid = ?::regclass and attname in ('org_id', 'department_id', 'backup_id')
           order by attname`,
              [schema + ".task"],
            ),
          ).toEqual([
            { attname: "backup_id", description: "Backup", atthasdef: false },
            {
              attname: "department_id",
              description: "Department",
              atthasdef: false,
            },
            { attname: "org_id", description: "Organization", atthasdef: true },
          ]);
          expect(
            await orm.schema.getUpdateSchemaSQL({ schema, wrap: false }),
          ).toBe("");
          expect(
            await orm.em.execute(
              "select trigger_name from information_schema.triggers where trigger_schema = ? and trigger_name = 'set_org'",
              [schema],
            ),
          ).toEqual([]);

          const em = orm.em.fork();
          const org = em.create(Organization, {});
          const department = em.create(Department, { org });
          await em.flush();
          await em.execute(
            `grant usage on schema "${schema}" to authenticated`,
          );
          await em.execute(
            `grant select, insert on "${schema}".task to authenticated`,
          );
          const scoped = em.fork({
            session: {
              role: "authenticated",
              variables: { "app.tenant.id": org.id },
            },
          });
          const task = scoped.create(Task, { department: department.id });
          await scoped.flush();
          expect(task.org.id).toBe(org.id);
          await expect(
            scoped.execute(
              `insert into "${schema}".task (id, org_id, department_id) values (?, null, ?)`,
              [randomUUID(), department.id],
            ),
          ).rejects.toMatchObject({ code: "42501" });
        } finally {
          await orm.em.execute(`drop schema if exists "${schema}" cascade`);
        }
      } finally {
        await app.close();
      }
    },
  );
});
