import {
  BigIntType,
  EntityManager,
  EntitySchema,
  MikroORM,
  type Ref,
} from "@mikro-orm/core";
import { PgliteDriver } from "@mikro-orm/pglite";
import { BaseEntity } from "@nest-boot/database";
import { RequestContext } from "@nest-boot/request-context";

import { ConnectionBuilder, CountPrecision } from "../../src/index.js";

class Board extends BaseEntity {}
class Ticket extends BaseEntity {
  board!: Ref<Board>;
}

const boardSchema = new EntitySchema({
  class: Board,
  extends: BaseEntity,
  properties: {
    id: { type: new BigIntType("string"), primary: true, autoincrement: false },
  },
});
const ticketSchema = new EntitySchema({
  class: Ticket,
  extends: BaseEntity,
  properties: { board: { kind: "m:1", entity: () => Board, ref: true } },
});
const { Connection } = new ConnectionBuilder(Ticket).build();

it("limits counts per bigint parent and isolates concurrent RLS sessions", async () => {
  const sql: string[] = [];
  const orm = await MikroORM.init({
    driver: PgliteDriver,
    dbName: "memory://",
    entities: [boardSchema, ticketSchema],
    debug: true,
    logger: (message) => {
      if (/join lateral/i.test(message)) {
        sql.push(message);
      }
    },
  });
  try {
    await orm.schema.create();
    const db = orm.em.getConnection();
    await db.execute("insert into board (id) values (1), (2), (3)");
    await db.execute(`insert into ticket (id, board_id)
      select gen_random_uuid(), b.id from board b, generate_series(1, 10001) n
      where n <= case b.id when 1 then 10000 when 2 then 10001 else 1 end`);
    await db.execute("create role reader");
    await db.execute("grant select on board, ticket to reader");
    await db.execute("alter table ticket enable row level security");
    await db.execute(`create policy workspace on ticket to reader
      using ((board_id <= 2) = (current_setting('app.workspace', true) = 'a'))`);
    const read = (workspace: string) =>
      RequestContext.run(
        async () => {
          const em = orm.em.fork({
            session: {
              role: "reader",
              variables: { "app.workspace": workspace },
            },
          });
          RequestContext.set(EntityManager, em);
          const boards = ["1", "2", "3"].map((id) =>
            em.getReference(Board, id),
          );
          const pages = await Promise.all(
            boards.map((board) =>
              Connection.findByParent(board, "board", { first: 2 }),
            ),
          );
          const counts = await Promise.all(
            boards.map((board) => Connection.countByParent(board, "board", {})),
          );
          return { sizes: pages.map((p) => p.edges.length), counts };
        },
        { type: "test" },
      );
    const [a, b] = await Promise.all([read("a"), read("b")]);
    expect(a.sizes).toEqual([2, 2, 0]);
    expect(b.sizes).toEqual([0, 0, 1]);
    const zero = { count: 0, precision: CountPrecision.EXACT };
    expect(a.counts).toEqual([
      { count: 10000, precision: CountPrecision.EXACT },
      { count: 10000, precision: CountPrecision.AT_LEAST },
      zero,
    ]);
    expect(b.counts).toEqual([
      zero,
      zero,
      { count: 1, precision: CountPrecision.EXACT },
    ]);
    expect(sql).toHaveLength(4);
  } finally {
    await orm.close(true);
  }
});
