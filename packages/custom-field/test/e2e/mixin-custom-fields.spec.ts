import { defineEntity, p } from "@mikro-orm/core";
import { MikroORM } from "@mikro-orm/pglite";
import { mixinPosition } from "@nest-boot/database";

import { mixinCustomFields } from "../../src/utils/mixin-custom-fields.util.js";

it("persists independent documents on plain and composed entities", async () => {
  const item = defineEntity({
    name: "RankedItem",
    extends: mixinCustomFields(mixinPosition()),
    properties: { id: p.integer().primary() },
  });
  const plain = defineEntity({
    name: "PlainItem",
    extends: mixinCustomFields(),
    properties: { id: p.integer().primary() },
  });
  const orm = await MikroORM.init({
    dbName: "memory://",
    entities: [item, plain],
  });
  try {
    await orm.schema.create();
    const em = orm.em.fork();
    await em.insert(plain, { id: 1 });
    await em.insertMany(item, [
      { id: 1, position: "A" },
      { id: 2, position: "B" },
    ]);
    const first = await em.findOneOrFail(item, 1);
    expect(first).toMatchObject({
      position: "A",
      customFields: {},
    });
    first.customFields = { estimate: 3 };
    await em.flush();
    const clean = orm.em.fork();
    expect((await clean.findOneOrFail(item, 2)).customFields).toEqual({});
    expect((await clean.findOneOrFail(plain, 1)).customFields).toEqual({});
    expect((await clean.findOneOrFail(item, 1)).customFields).toEqual({
      estimate: 3,
    });
  } finally {
    await orm.close(true);
  }
});
