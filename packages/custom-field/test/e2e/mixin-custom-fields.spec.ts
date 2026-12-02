import { defineEntity } from "@mikro-orm/core";
import { MikroORM } from "@mikro-orm/pglite";
import { BaseEntity, mixinPosition } from "@nest-boot/database";

import { mixinCustomFields } from "../../src/utils/mixin-custom-fields.util.js";

it("persists independent documents on plain and composed entities", async () => {
  const item = defineEntity({
    name: "RankedItem",
    extends: mixinCustomFields(mixinPosition(BaseEntity)),
    properties: {},
  });
  const plain = defineEntity({
    name: "PlainItem",
    extends: mixinCustomFields(BaseEntity),
    properties: {},
  });
  const orm = await MikroORM.init({
    dbName: "memory://",
    entities: [item, plain],
  });
  try {
    await orm.schema.create();
    const em = orm.em.fork();
    const plainRow = em.create(plain, {});
    const first = em.create(item, { position: "A" });
    const second = em.create(item, { position: "B" });
    await em.flush();
    expect(first).toMatchObject({
      position: "A",
      customFields: {},
    });
    first.customFields = { estimate: 3 };
    await em.flush();
    const clean = orm.em.fork();
    expect((await clean.findOneOrFail(item, second.id)).customFields).toEqual(
      {},
    );
    expect(
      (await clean.findOneOrFail(plain, plainRow.id)).customFields,
    ).toEqual({});
    expect((await clean.findOneOrFail(item, first.id)).customFields).toEqual({
      estimate: 3,
    });
  } finally {
    await orm.close(true);
  }
});
