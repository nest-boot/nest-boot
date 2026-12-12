import { EntityManager } from "@mikro-orm/core";
import { MikroORM, PgliteDriver } from "@mikro-orm/pglite";
import { Workspace } from "@nest-boot/auth";
import { DatabaseModule } from "@nest-boot/database";
import { RequestContext } from "@nest-boot/request-context";
import { Test } from "@nestjs/testing";

import { CustomFieldDefinition } from "../../src/entities/custom-field-definition.entity.js";
import { CustomFieldType } from "../../src/enums/custom-field-type.enum.js";
import { CustomFieldDefinitionRepository } from "../../src/repositories/custom-field-definition.repository.js";

it("batches definition keys by manager, workspace and owner type", async () => {
  const app = await Test.createTestingModule({
    imports: [
      DatabaseModule.forRoot({
        driver: PgliteDriver,
        dbName: "memory://",
        entities: [Workspace],
      }),
    ],
    providers: [CustomFieldDefinitionRepository],
  }).compile();
  try {
    const orm = app.get(MikroORM);
    const seed = orm.em.fork();
    await seed.execute("create role authenticated");
    await seed.execute("create role anonymous");
    await orm.schema.create();
    const alpha = seed.create(Workspace, { name: "Alpha" });
    const beta = seed.create(Workspace, { name: "Beta" });
    const field = { key: "size", name: "Size", type: CustomFieldType.INTEGER };
    const issue = seed.create(CustomFieldDefinition, {
      ...field,
      workspace: alpha,
      ownerType: "Issue",
    });
    const project = seed.create(CustomFieldDefinition, {
      ...field,
      workspace: alpha,
      ownerType: "Project",
    });
    const other = seed.create(CustomFieldDefinition, {
      ...field,
      workspace: beta,
      ownerType: "Issue",
    });
    await seed.flush();

    const definitions = app.get(CustomFieldDefinitionRepository);
    const first = orm.em.fork();
    const second = orm.em.fork();
    const firstFind = vi.spyOn(first, "find");
    const secondFind = vi.spyOn(second, "find");
    await RequestContext.run(
      async () => {
        RequestContext.set(EntityManager, first);
        const reads = Array.from({ length: 50 }, () =>
          definitions.loadByKeys(alpha.id, "Issue", [
            "size",
            "missing",
            "size",
          ]),
        );
        const projectRead = definitions.loadByKeys(alpha.id, "Project", [
          "size",
        ]);
        const otherRead = definitions.loadByKeys(beta.id, "Issue", ["size"]);
        RequestContext.set(EntityManager, second);
        const secondRead = definitions.loadByKeys(alpha.id, "Issue", ["size"]);
        for (const batch of await Promise.all(reads)) {
          expect(batch.map((row) => row?.id ?? null)).toEqual([
            issue.id,
            null,
            issue.id,
          ]);
        }
        expect((await projectRead)[0]?.id).toBe(project.id);
        expect((await otherRead)[0]?.id).toBe(other.id);
        expect((await secondRead)[0]?.id).toBe(issue.id);
      },
      { type: "test" },
    );
    expect(firstFind).toHaveBeenCalledTimes(3);
    expect(secondFind).toHaveBeenCalledOnce();
  } finally {
    await app.close();
  }
});
