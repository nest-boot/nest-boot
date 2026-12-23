import {
  Collection,
  EntityManager,
  EntitySchema,
  MikroORM,
} from "@mikro-orm/core";
import { PgliteDriver } from "@mikro-orm/pglite";
import { BaseEntity } from "@nest-boot/database";
import { RequestContext } from "@nest-boot/request-context";

import {
  type ConnectionArgsInterface,
  ConnectionBuilder,
  OrderDirection,
} from "../../src/index.js";
import { encodeCursor } from "../../src/utils/encode-cursor.util.js";
import { fixtureId } from "../fixture-id.js";

class Label extends BaseEntity {
  name!: string;
  rank!: number;
  workspace!: string;
}
class Issue extends BaseEntity {
  labels = new Collection<Label>(this);
}

const labelSchema = new EntitySchema({
  class: Label,
  extends: BaseEntity,
  properties: {
    rank: { type: "number" },
    name: { type: "string" },
    workspace: { type: "string" },
  },
});
const issueSchema = new EntitySchema({
  class: Issue,
  extends: BaseEntity,
  properties: {
    labels: {
      kind: "m:n",
      entity: () => Label,
      owner: true,
      pivotTable: "assignments",
      joinColumn: "source",
      inverseJoinColumn: "target",
    },
  },
});
const { Connection } = new ConnectionBuilder(Label)
  .addField({ field: "name", type: "string", sortable: true, filterable: true })
  .addField({ field: "rank", type: "number", filterable: true })
  .build();

describe("native many-to-many connections", () => {
  let orm: MikroORM<PgliteDriver>;
  const sql: string[] = [];
  beforeAll(async () => {
    orm = await MikroORM.init({
      driver: PgliteDriver,
      dbName: "memory://",
      entities: [labelSchema, issueSchema],
      debug: true,
      logger: (message) => {
        if (/select .*from "label"/i.test(message)) {
          sql.push(message);
        }
      },
    });
    await orm.schema.create();
    const em = orm.em.fork();
    const label = (id: number, name: string, workspace = "local") =>
      em.create(Label, { id: fixtureId(id), rank: id, name, workspace });
    const shared = label(1, "A");
    const hidden = label(2, "A", "other");
    const second = label(3, "B");
    const third = label(4, "C");
    const fourth = label(5, "D");
    const issue = (id: number, labels: Label[]) =>
      em.create(Issue, { id: fixtureId(id).replace(/^0/, "a"), labels });
    issue(11, [shared, hidden, second, third]);
    issue(12, [shared, hidden, fourth]);
    issue(13, [hidden]);
    await em.flush();
  });
  afterAll(async () => {
    await orm.close(true);
  });
  const run = (test: (parents: Issue[]) => Promise<void>) =>
    RequestContext.run(
      async () => {
        const em = orm.em.fork();
        RequestContext.set(EntityManager, em);
        sql.length = 0;
        const parents = await em.find(Issue, {}, { orderBy: { id: "asc" } });
        // A reference can use different UUID casing from the same row read from PostgreSQL.
        const repeated = em.getReference(Issue, parents[0].id.toUpperCase());
        expect(repeated.id).not.toBe(parents[0].id);
        await test([...parents, repeated]);
      },
      { type: "test" },
    );
  const options = { where: { workspace: "local" } };
  const orderBy = { field: "name", direction: OrderDirection.ASC } as const;
  const read = (parent: Issue, args: ConnectionArgsInterface<Label>) =>
    Connection.findByParent(
      parent,
      "labels",
      { ...args, orderBy },
      { ...options, fields: ["name"] },
    );

  it("keeps shared nodes on every page, filtering before each limit", async () => {
    await run(async (parents) => {
      const batch = (args: ConnectionArgsInterface<Label>) =>
        Promise.all(parents.map((parent) => read(parent, args)));
      const pages = await batch({ first: 1 });
      expect(sql).toHaveLength(2);
      expect(sql[0]).toMatch(/join lateral .*"assignments".* limit 2/i);
      expect(pages.map((p) => p.edges.map((e) => e.node.name))).toEqual([
        ["A"],
        ["A"],
        [],
        ["A"],
      ]);
      expect(pages.map((p) => p.pageInfo.hasNextPage)).toEqual([
        true,
        true,
        false,
        true,
      ]);
      const after = pages[0].edges[0].cursor;
      const next = await batch({ first: 1, after });
      expect(next.map((p) => p.edges.map((e) => e.node.name))).toEqual([
        ["B"],
        ["D"],
        [],
        ["B"],
      ]);
      expect(next.map((p) => p.pageInfo.hasNextPage)).toEqual([
        true,
        false,
        false,
        true,
      ]);
      const before = next[1].edges[0].cursor;
      const previous = await batch({ last: 2, before });
      for (const [i, parent] of parents.entries()) {
        expect(previous[i]).toEqual(await read(parent, { last: 2, before }));
      }
      expect(parents[0].labels.isInitialized()).toBe(false);
    });
  });
  it("groups counts for custom join columns with zeroes and repeated parents", async () => {
    await run(async (parents) => {
      const count = (p: Issue) =>
        Connection.countByParent(
          p,
          "labels",
          { filter: { name: { $ne: "A" } } },
          options,
        );
      const counts = await Promise.all(parents.map(count));
      expect(sql).toHaveLength(1);
      expect(sql[0]).toMatch(/join lateral .*"assignments".*limit 10001/i);
      expect(counts.map((c) => c.count)).toEqual([2, 1, 0, 2]);
      for (const [i, parent] of parents.entries()) {
        expect(counts[i]).toEqual(await count(parent));
      }
    });
  });

  it("shares the largest page per owner without changing each alias's pageInfo", async () => {
    await run(async (parents) => {
      const queries = parents.flatMap((parent) =>
        [1, 3].map((first) => () => read(parent, { first })),
      );
      const expected = [];
      for (const query of queries) {
        expected.push(await query());
      }
      sql.length = 0;
      expect(await Promise.all(queries.map((query) => query()))).toEqual(
        expected,
      );
      expect(sql).toHaveLength(2);
      expect(sql[0]).toMatch(/join lateral .* limit 4/i);
    });
  });

  it("shares equivalent search and service predicates across owners", async () => {
    await run(async ([a, b]) => {
      const where = { $and: [options.where, { name: "A" }] };
      const read = () =>
        Connection.findByParent(
          a,
          "labels",
          { first: 1, query: "name:A" },
          options,
        );
      const pages = await Promise.all([
        read(),
        Connection.findByParent(b, "labels", { first: 1 }, { where }),
      ]);
      expect(pages.map((page) => page.edges.map((e) => e.node.id))).toEqual([
        [fixtureId(1)],
        [fixtureId(1)],
      ]);
      expect(sql).toHaveLength(2);
      expect(sql[0]).toMatch(/join lateral/i);
      expect(sql[1]).toContain('"workspace"');
    });
  });

  it("merges equivalent top-level conditions without mixing workspace restrictions", async () => {
    await run(async () => {
      const args = { first: 1 };
      const local = { where: { name: "A", workspace: "local" } };
      const redundant = { query: "name:A", filter: { name: { $eq: "A" } } };
      const other = { where: { workspace: "other" } };
      const pages = await Promise.all([
        Connection.find({ ...args, query: "name:A" }, options),
        Connection.find({ ...args, query: 'name:"A"' }, options),
        Connection.find({ ...args, filter: { name: "A" } }, options),
        Connection.find(args, local),
        Connection.find({ ...args, ...redundant }, local),
        Connection.find({ ...args, query: "name:A" }, other),
      ]);
      expect(pages.map((page) => page.edges[0].node.id)).toEqual(
        [1, 1, 1, 1, 1, 2].map(fixtureId),
      );
      expect(sql).toHaveLength(2);
      sql.length = 0;
      const counts = await Promise.all([
        Connection.count({ query: "name:A" }, options),
        Connection.count({ filter: { name: "A" } }, options),
        Connection.count({}, local),
        Connection.count(redundant, local),
      ]);
      expect(counts.map((c) => c.count)).toEqual([1, 1, 1, 1]);
      expect(sql).toHaveLength(1);
    });
  });

  it("batches intersected lists without widening the workspace scope", async () => {
    await run(async () => {
      const scope = {
        where: { workspace: "local", name: { $in: ["B", "A", "C"] } },
      };
      const pages = await Promise.all([
        Connection.find(
          { first: 5, orderBy, filter: { name: { $in: ["D", "A", "B"] } } },
          scope,
        ),
        Connection.find(
          { first: 5, orderBy, filter: { name: { $in: ["B", "A", "B"] } } },
          options,
        ),
      ]);
      const ids = [fixtureId(1), fixtureId(3)];
      expect(pages.map((page) => page.edges.map((e) => e.node.id))).toEqual([
        ids,
        ids,
      ]);
      expect(sql).toHaveLength(1);
      expect(sql[0].match(/"name" in /gi)).toHaveLength(1);
      const empty = await Connection.count(
        { filter: { name: { $in: ["D"] } } },
        scope,
      );
      expect(empty.count).toBe(0);
    });
  });

  it("batches equivalent numeric ranges for parent pages and counts", async () => {
    await run(async ([a, b]) => {
      const scope = {
        where: { workspace: "local", rank: { $gte: 1, $lte: 5 } },
      };
      const filter = { rank: { $gt: 1, $lt: 5 } };
      const tight = { where: { ...options.where, ...filter } };
      const pages = await Promise.all([
        Connection.findByParent(
          a,
          "labels",
          { first: 1, filter, orderBy },
          scope,
        ),
        Connection.findByParent(b, "labels", { first: 1, orderBy }, tight),
      ]);
      expect(pages.map((page) => page.edges.map((e) => e.node.id))).toEqual([
        [fixtureId(3)],
        [],
      ]);
      expect(pages.map((page) => page.pageInfo.hasNextPage)).toEqual([
        true,
        false,
      ]);
      expect(sql).toHaveLength(2);
      expect(sql[0]).toMatch(/join lateral/i);
      expect(sql[0].match(/"rank" [<>]/g)).toHaveLength(2);
      sql.length = 0;
      const counts = await Promise.all([
        Connection.countByParent(a, "labels", { filter }, scope),
        Connection.countByParent(b, "labels", {}, tight),
      ]);
      expect(counts.map((c) => c.count)).toEqual([2, 0]);
      expect(sql).toHaveLength(1);
      expect(sql[0].match(/"rank" [<>]/g)).toHaveLength(2);
    });
  });

  it("shares equivalent UUID filters even beside an unsupported comparison", async () => {
    await run(async ([parent]) => {
      const id = fixtureId(1);
      const name = { $ne: "D" };
      const mixed = {
        id: { $in: [parent.id.toUpperCase(), id] },
        name,
        workspace: "local",
      };
      const split = {
        $and: [{ name }, { id: { $in: [id, parent.id] }, workspace: "local" }],
      };
      const pages = await Promise.all(
        [mixed, split].map((where) => Connection.find({ first: 2 }, { where })),
      );
      expect(pages.map((p) => p.edges.map((e) => e.node.id))).toEqual([
        [id],
        [id],
      ]);
      expect(sql).toHaveLength(1);
      sql.length = 0;
      const counts = await Promise.all(
        [parent.id, parent.id.toUpperCase()].map((key) =>
          Connection.count(
            { filter: { id: { $eq: key } } },
            { where: { id: { $in: [key, id] }, workspace: "local" } },
          ),
        ),
      );
      expect(counts.map((c) => c.count)).toEqual([0, 0]);
      expect(sql).toHaveLength(1);
    });
  });

  it("shares pages with differently cased UUID boundaries, including tie breakers", async () => {
    await run(async ([parent]) => {
      for (const order of [undefined, orderBy]) {
        const page = (id: string) =>
          Connection.find(
            {
              first: 2,
              orderBy: order,
              after: encodeCursor({ id, ...(order && { value: "A" }) }),
            },
            options,
          );
        sql.length = 0;
        const [a, b] = await Promise.all([
          page(parent.id),
          page(parent.id.toUpperCase()),
        ]);
        expect(a.edges.length).toBeGreaterThan(0);
        expect(a).toEqual(b);
        expect(sql).toHaveLength(1);
      }
    });
  });

  it("lets PostgreSQL resolve a compact UUID parent without losing its rows", async () => {
    await run(async ([a, b]) => {
      const em = RequestContext.getOrThrow(EntityManager);
      const compact = em.getReference(Issue, a.id.replaceAll("-", ""));
      const [first, second] = await Promise.all(
        [compact, b].map((p) =>
          Connection.countByParent(p, "labels", {}, options),
        ),
      );
      expect([first.count, second.count]).toEqual([3, 2]);
    });
  });

  it("distinguishes a cursor from an equivalent service boundary for pageInfo", async () => {
    await run(async () => {
      const id = fixtureId(4);
      const [cursor, restricted] = await Promise.all([
        Connection.find({ first: 1, after: encodeCursor({ id }) }),
        Connection.find({ first: 1 }, { where: { id: { $lt: id } } }),
      ]);
      expect(cursor.edges[0].node.id).toBe(restricted.edges[0].node.id);
      expect(cursor.pageInfo.hasPreviousPage).toBe(true);
      expect(restricted.pageInfo.hasPreviousPage).toBe(false);
      expect(sql).toHaveLength(2);
    });
  });

  it("still parses search terms for explicitly unbatched reads", async () => {
    await run(async () => {
      const page = await Connection.find(
        { first: 1, query: "name:B" },
        { refresh: true },
      );
      expect(page.edges.map((edge) => edge.node.name)).toEqual(["B"]);
      expect(sql).toHaveLength(1);
    });
  });
});
