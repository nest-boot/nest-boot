import {
  BigIntType,
  Collection,
  EntityManager,
  EntitySchema,
  MikroORM,
  type Ref,
} from "@mikro-orm/core";
import { PgliteDriver } from "@mikro-orm/pglite";
import { BaseEntity } from "@nest-boot/database";
import { RequestContext } from "@nest-boot/request-context";

import { ConnectionBuilder, CountPrecision } from "../../src/index.js";

class Board extends BaseEntity {
  tickets = new Collection<Ticket>(this);
}
class Ticket extends BaseEntity {
  board!: Ref<Board>;
}

const boardSchema = new EntitySchema<Board, Omit<BaseEntity, "id">>({
  class: Board,
  extends: BaseEntity,
  properties: {
    tickets: {
      kind: "1:m",
      entity: () => Ticket,
      mappedBy: "board",
    },
    id: { type: new BigIntType("string"), primary: true, autoincrement: false },
  },
});
const ticketSchema = new EntitySchema({
  class: Ticket,
  extends: BaseEntity,
  properties: {
    board: { kind: "m:1", entity: () => Board, ref: true, eager: true },
  },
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
          const boards = ["1", "2", "3", "01", "+3"].map((id) =>
            em.getReference(Board, id),
          );
          const pages = await Promise.all(
            boards.map((board) =>
              Connection.findByParent(board, "tickets", { first: 2 }),
            ),
          );
          const counts = await Promise.all(
            boards.map((board) =>
              Connection.countByParent(board, "tickets", {}),
            ),
          );
          const total = await Connection.count({});
          return { sizes: pages.map((p) => p.edges.length), counts, total };
        },
        { type: "test" },
      );
    const [a, b] = await Promise.all([read("a"), read("b")]);
    expect(a.total).toEqual({
      count: 10000,
      precision: CountPrecision.AT_LEAST,
    });
    expect(b.total).toEqual({ count: 1, precision: CountPrecision.EXACT });
    expect(a.sizes).toEqual([2, 2, 0, 2, 0]);
    expect(b.sizes).toEqual([0, 0, 1, 0, 1]);
    const zero = { count: 0, precision: CountPrecision.EXACT };
    expect(a.counts).toEqual([
      { count: 10000, precision: CountPrecision.EXACT },
      { count: 10000, precision: CountPrecision.AT_LEAST },
      zero,
      { count: 10000, precision: CountPrecision.EXACT },
      zero,
    ]);
    expect(b.counts).toEqual([
      zero,
      zero,
      { count: 1, precision: CountPrecision.EXACT },
      zero,
      { count: 1, precision: CountPrecision.EXACT },
    ]);
    expect(sql).toHaveLength(4);
  } finally {
    await orm.close(true);
  }
});

it("keeps visible tickets in pages and counts when RLS hides their eager board", async () => {
  const orm = await MikroORM.init({
    driver: PgliteDriver,
    dbName: "memory://",
    entities: [boardSchema, ticketSchema],
  });
  try {
    await orm.schema.create();
    const db = orm.em.getConnection();
    await db.execute("insert into board (id) values (1), (2)");
    await db.execute(`insert into ticket (id, board_id)
      select gen_random_uuid(), b.id from board b, generate_series(1, 2)`);
    await db.execute("create role reader");
    await db.execute("grant select on board, ticket to reader");
    await db.execute("alter table board enable row level security");
    await db.execute(
      "create policy visible_board on board to reader using (id = 1)",
    );
    await RequestContext.run(
      async () => {
        const em = orm.em.fork({ session: { role: "reader" } });
        RequestContext.set(EntityManager, em);
        const boards = ["1", "2"].map((id) => em.getReference(Board, id));
        const page = (board: Board) =>
          Connection.findByParent(board, "tickets", { first: 1 });
        const single = await page(boards[1]);
        const pages = await Promise.all(boards.map(page));
        const counts = await Promise.all(
          boards.map((board) => Connection.countByParent(board, "tickets", {})),
        );
        expect(single.pageInfo.hasNextPage).toBe(true);
        expect(pages[1].pageInfo).toEqual(single.pageInfo);
        expect(pages.map((p) => p.edges.length)).toEqual([1, 1]);
        expect(counts.map((c) => c.count)).toEqual([2, 2]);
        const all = await Connection.find({ first: 10 });
        expect(all.edges).toHaveLength(4);
        expect(all.edges.every(({ node }) => !node.board.isInitialized())).toBe(
          true,
        );
        expect((await Connection.count({})).count).toBe(4);
        const options = {
          where: { board: { createdAt: { $gte: new Date(0) } } },
        };
        const filtered = await Connection.find({ first: 10 }, options);
        expect(filtered.edges.map(({ node }) => node.board.id)).toEqual([
          "1",
          "1",
        ]);
        expect((await Connection.count({}, options)).count).toBe(2);
      },
      { type: "test" },
    );
  } finally {
    await orm.close(true);
  }
});
