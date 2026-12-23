import {
  BigIntType,
  EntityManager,
  EntitySchema,
  MikroORM,
} from "@mikro-orm/core";
import { PgliteDriver } from "@mikro-orm/pglite";
import { BaseEntity } from "@nest-boot/database";
import { REQUEST, RequestContext } from "@nest-boot/request-context";

import { ConnectionBuilder, OrderDirection } from "../../src/index.js";
import { encodeCursor } from "../../src/utils/encode-cursor.util.js";
import { fixtureId } from "../fixture-id.js";

class Task extends BaseEntity {
  due!: string | null;
}
class Entry extends BaseEntity {}

const task = new EntitySchema({
  class: Task,
  extends: BaseEntity,
  properties: { due: { type: "date", nullable: true } },
});
const entry = new EntitySchema<Entry, Omit<BaseEntity, "id">>({
  class: Entry,
  extends: BaseEntity,
  properties: {
    id: { type: new BigIntType("string"), primary: true, autoincrement: false },
  },
});

const { Connection: Tasks } = new ConnectionBuilder(Task)
  .addField({ field: "due", type: "date", sortable: true })
  .addField({
    field: "created_at",
    replacement: "createdAt",
    type: "datetime",
    sortable: true,
  })
  .build();
const { Connection: Entries } = new ConnectionBuilder(Entry).build();

it("rejects invalid cursor keys and timestamps before SQL in either direction", async () => {
  const queries: string[] = [];
  const orm = await MikroORM.init({
    driver: PgliteDriver,
    dbName: "memory://",
    entities: [task, entry],
    debug: true,
    logger: (line) => {
      if (/select .*from "(task|entry)"/i.test(line)) {
        queries.push(line);
      }
    },
  });
  try {
    await orm.schema.create();
    await RequestContext.run(
      async () => {
        RequestContext.set(EntityManager, orm.em.fork());
        // A cursor already describes a database value and never uses the client offset.
        RequestContext.set(REQUEST, {
          headers: { "x-timezone-offset": "invalid" },
        });
        const id = fixtureId(1);
        const direction = OrderDirection.ASC;
        const invalid = { extensions: { code: "BAD_USER_INPUT" } };
        for (const forward of [true, false]) {
          const page = (key: string, value?: string | null) => {
            const cursor = encodeCursor({ id: key, value });
            return forward
              ? { first: 1, after: cursor }
              : { last: 1, before: cursor };
          };
          queries.length = 0;
          await expect(Tasks.find(page("not-a-uuid"))).rejects.toMatchObject(
            invalid,
          );
          await expect(
            Tasks.find({
              ...page("01900000-0000-7000-0000-000000000001", null),
              orderBy: { field: "due", direction },
            }),
          ).rejects.toMatchObject(invalid);
          await expect(
            Tasks.find({
              ...page(id, "0000-02-29"),
              orderBy: { field: "due", direction },
            }),
          ).rejects.toMatchObject(invalid);
          await expect(
            Tasks.find({
              ...page(id, "2028-01-01T00:00:00+23:00"),
              orderBy: { field: "createdAt", direction },
            }),
          ).rejects.toMatchObject(invalid);
          await expect(
            Entries.find(page("9223372036854775808")),
          ).rejects.toMatchObject(invalid);
          await expect(Entries.find(page("bad-id"))).rejects.toMatchObject(
            invalid,
          );
          expect(queries).toHaveLength(0);

          await Tasks.find({
            ...page(id, null),
            orderBy: { field: "due", direction },
          });
          await Tasks.find({
            ...page(id, "2028-02-29T00:00:00+15:59"),
            orderBy: { field: "createdAt", direction },
          });
          await Entries.find(page("-9223372036854775808"));
          expect(queries).toHaveLength(3);
        }
      },
      { type: "test" },
    );
  } finally {
    await orm.close(true);
  }
});
