import { EntityManager, MikroORM } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import { type MikroORM as PgliteORM, PgliteDriver } from "@mikro-orm/pglite";
import {
  AuthAbility,
  AuthModule,
  mixinWorkspace,
  Workspace,
} from "@nest-boot/auth";
import { BaseEntity, DatabaseModule } from "@nest-boot/database";
import { RequestContext } from "@nest-boot/request-context";
import { ScheduleModule } from "@nest-boot/schedule";
import { Module } from "@nestjs/common";
import { Test } from "@nestjs/testing";

import { CustomFieldModule } from "../../src/custom-field.module.js";
import { CustomFieldDefinition } from "../../src/entities/custom-field-definition.entity.js";
import { CustomFieldType } from "../../src/enums/custom-field-type.enum.js";
import { CustomFieldService } from "../../src/services/custom-field.service.js";
import { mixinCustomFields } from "../../src/utils/mixin-custom-fields.util.js";

@Entity()
class Issue extends mixinWorkspace(mixinCustomFields(BaseEntity)) {}

@Module({})
class MockScheduleModule {}

afterEach(() => {
  vi.unstubAllEnvs();
});

it("uses UUIDv7 definition IDs for JSON patches with bigint workspace keys", async () => {
  vi.stubEnv("APP_SECRET", crypto.randomUUID() + crypto.randomUUID());
  const app = await Test.createTestingModule({
    imports: [
      DatabaseModule.forRoot({
        driver: PgliteDriver,
        dbName: "memory://",
        entities: [Issue],
      }),
      AuthModule.forRoot({
        baseURL: "http://localhost",
        primaryKey: { type: "bigint", generate: () => "9007199254740993" },
        features: { workspace: { enabled: true } },
      }),
      CustomFieldModule.forFeature([Issue]),
    ],
  })
    .overrideModule(ScheduleModule)
    .useModule(MockScheduleModule)
    .compile();
  try {
    await app.init();
    const orm = app.get<PgliteORM>(MikroORM);
    await orm.em.execute("create role authenticated nologin");
    await orm.em.execute("create role anonymous nologin");
    await orm.schema.create();
    const em = orm.em.fork();
    const workspace = em.create(Workspace, { name: "Test" });
    const issue = em.create(Issue, { workspace });
    const definition = em.create(CustomFieldDefinition, {
      workspace,
      ownerType: "Issue",
      key: "label",
      name: "Label",
      type: CustomFieldType.TEXT,
    });
    await em.flush();
    expect(workspace.id).toBe("9007199254740993");
    expect(definition.id).toMatch(/^[0-9a-f-]{14}7/);
    const service = app.get(CustomFieldService);
    await RequestContext.run(
      async () => {
        RequestContext.set(EntityManager, em);
        RequestContext.set(Workspace, workspace);
        RequestContext.set(
          AuthAbility,
          new AuthAbility([{ action: "read", subject: Issue }]),
        );
        expect(await service.getDefinition(definition.id)).toBe(definition);
        await em.transactional(() =>
          service.applyValueChanges(issue, [
            { definitionId: definition.id, value: "Open" },
          ]),
        );
        expect(
          (await em.fork().findOneOrFail(Issue, issue.id)).customFields,
        ).toEqual({ [definition.id]: "Open" });
      },
      { type: "test" },
    );
  } finally {
    await app.close();
  }
});
