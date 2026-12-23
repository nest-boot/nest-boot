import { EntityManager, MikroORM } from "@mikro-orm/core";
import { PgliteDriver } from "@mikro-orm/pglite";
import { DatabaseModule } from "@nest-boot/database";
import { GraphQLModule, GraphQLSchemaHost } from "@nest-boot/graphql";
import { RequestContext } from "@nest-boot/request-context";
import { ModuleRef } from "@nestjs/core";
import { Test, type TestingModule } from "@nestjs/testing";
import { graphql } from "graphql";

import {
  type ConnectionArgsInterface,
  GraphQLConnectionModule,
  OrderDirection,
} from "../../src/index.js";
import {
  Comment,
  CommentResolver,
  Connection,
  schema,
} from "../comment.fixture.js";
import { fixtureId } from "../fixture-id.js";

describe("nested connection queries", () => {
  let app: TestingModule;
  const sql: string[] = [];
  const run = <T>(fn: () => Promise<T>) =>
    RequestContext.run(fn, {
      type: "test",
      moduleRef: app.get(ModuleRef),
    });

  const getParent = (id: number) =>
    app.get(MikroORM).em.getReference(Comment, fixtureId(id));

  beforeAll(async () => {
    app = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [schema],
          healthCheck: false,
          debug: true,
          logger: (message) => {
            if (/select .*from "comment"/i.test(message)) {
              sql.push(message);
            }
          },
        }),
        GraphQLModule.forRoot({ autoSchemaFile: true }),
        GraphQLConnectionModule,
      ],
      providers: [CommentResolver],
    }).compile();
    await app.init();
    const orm = app.get(MikroORM<PgliteDriver>);
    await orm.schema.create();
    const em = orm.em.fork();
    const add = (id: number, body: string, parent?: number, visible = true) =>
      em.create(Comment, {
        id: fixtureId(id),
        body,
        visible,
        original: id === 11 ? fixtureId(2) : null,
        parent: parent ? fixtureId(parent) : null,
        createdAt: new Date(0),
      });
    add(1, "bug");
    add(2, "bug");
    add(3, "bug");
    add(4, "ignored");
    add(11, "fix", 1);
    add(12, "fix", 1);
    add(13, "fix", 1);
    add(14, "fix", 1, false);
    add(15, "other", 1);
    add(21, "fix", 2);
    add(31, "other", 3);
    add(111, "test", 11);
    add(121, "test", 12);
    add(122, "test", 12);
    add(131, "unrelated", 13);
    add(211, "test", 21);
    await em.flush();
  });
  afterAll(async () => {
    await app?.close();
  });
  beforeEach(() => {
    sql.length = 0;
  });

  const query = (source: string) =>
    run(async () => {
      const result = await graphql({
        schema: app.get(GraphQLSchemaHost).schema,
        source,
      });
      expect(result.errors).toBeUndefined();
      return result.data;
    });

  it("scopes counts to the same parent, search and filters as pages", async () => {
    await run(async () => {
      const parent = getParent(1);
      const args = { query: "fix", filter: { visible: true } };
      const page = await Connection.findByParent(parent, "responses", {
        ...args,
        first: 5,
      });
      expect(page.edges).toHaveLength(3);
      expect(await Connection.countByParent(parent, "responses", args)).toEqual(
        {
          count: 3,
          precision: "EXACT",
        },
      );
      expect(
        await Connection.countByParent(parent, "responses", args, {
          where: { parent: fixtureId(2) },
        }),
      ).toMatchObject({ count: 0 });
      expect(await Connection.count(args)).toMatchObject({ count: 4 });
    });
  });

  it("filters before paginating each parent and issues one SELECT per level", async () => {
    const data = await query(`{
      comments(first:15, query:"bug") {
        edges { node { id
          children(first:2, query:"fix", filter:{visible:true}) {
            pageInfo { hasNextPage }
            edges { node { id
              children(first:1, query:"test") {
                pageInfo { hasNextPage }
                edges { node { id } }
              }
            } }
          }
        } }
      }
    }`);
    const edge = (id: number, children?: object) => ({
      node: { id: fixtureId(id), ...(children && { children }) },
    });
    const page = (hasNextPage: boolean, ...edges: object[]) => ({
      pageInfo: { hasNextPage },
      edges,
    });
    expect(data).toEqual({
      comments: {
        edges: [
          edge(3, page(false)),
          edge(2, page(false, edge(21, page(false, edge(211))))),
          edge(
            1,
            page(true, edge(13, page(false)), edge(12, page(true, edge(122)))),
          ),
        ],
      },
    });
    for (const statement of sql.slice(1)) {
      expect(statement).toMatch(/join lateral .*"parent_id" = .*limit /i);
      expect(statement).toContain("plainto_tsquery");
    }
    expect(sql).toHaveLength(3);
  });

  it("shares aliases filtered by a nullable many-to-one path", async () => {
    const data = await query(`{
      comments(first:3, query:"bug") { edges { node {
        small: children(first:1,filter:{original_body:"bug"},orderBy:{field:ID,direction:ASC}) { edges { node { id } } }
        large: children(first:3,filter:{original_body:"bug"},orderBy:{field:ID,direction:ASC}) { edges { node { id } } }
      } } }
    }`);
    const page = (...ids: number[]) => ({
      edges: ids.map((id) => ({ node: { id: fixtureId(id) } })),
    });
    expect(data).toEqual({
      comments: {
        edges: [
          { node: { small: page(), large: page() } },
          { node: { small: page(), large: page() } },
          { node: { small: page(11), large: page(11) } },
        ],
      },
    });
    expect(sql.filter((q) => q.includes("lateral"))).toHaveLength(1);
    expect(sql.find((q) => q.includes("lateral"))).toMatch(
      /"body" = .*order by .*"id" asc.*limit 4/i,
    );
  });

  it("keeps aliases with different searches and filters separate", async () => {
    const data = await query(`{
      comments(first:3, query:"bug") { edges { node {
        fixes: children(first:1, query:"fix", filter:{visible:true}) { edges { node { id } } }
        hidden: children(first:1, query:"fix", filter:{visible:false}) { edges { node { id } } }
        other: children(first:1, query:"other", filter:{visible:true}) { edges { node { id } } }
      } } }
    }`);
    const page = (id?: number) => ({
      edges: id ? [{ node: { id: fixtureId(id) } }] : [],
    });
    expect(data).toEqual({
      comments: {
        edges: [
          { node: { fixes: page(), hidden: page(), other: page(31) } },
          { node: { fixes: page(21), hidden: page(), other: page() } },
          { node: { fixes: page(13), hidden: page(14), other: page(15) } },
        ],
      },
    });
    expect(sql).toHaveLength(4);
  });

  it("matches individual cursor pages with tied dates and repeated parents", async () => {
    await run(async () => {
      const read = (parent: number, args: ConnectionArgsInterface<Comment>) =>
        Connection.findByParent(getParent(parent), "responses", {
          ...args,
          orderBy: { field: "createdAt", direction: OrderDirection.ASC },
        });
      const { pageInfo } = await read(1, { first: 2 });
      const pages = [
        { first: 1, after: pageInfo.endCursor },
        { last: 2, before: pageInfo.endCursor },
      ];
      const requests = pages.flatMap((args) =>
        [1, 2, 1].map((parent) => () => read(parent, args)),
      );
      const expected = [];
      for (const get of requests) {
        expected.push(await get());
      }
      sql.length = 0;
      expect(await Promise.all(requests.map((get) => get()))).toEqual(expected);
      expect(sql).toHaveLength(2);
      await read(1, pages[0]);
      expect(sql).toHaveLength(3);
      expect(sql[2]).not.toContain("row_number");
    });
  });

  it("never combines unrelated application scopes or different requests", async () => {
    const read = (parent: number, visible: boolean) =>
      Connection.findByParent(
        getParent(parent),
        "responses",
        { first: 2 },
        { where: { visible } },
      );
    const pages = await Promise.all([
      run(async () => await Promise.all([read(1, false), read(2, true)])),
      run(async () => await read(1, true)),
    ]);
    expect(sql).toHaveLength(3);
    expect(
      pages.flat().map((page) => page.edges.map((edge) => edge.node.id)),
    ).toEqual([[14], [21], [15, 13]].map((ids) => ids.map(fixtureId)));
  });

  it("distinguishes two foreign keys to the same entity", async () => {
    const pages = await run(() => {
      const parent = getParent(2);
      return Promise.all([
        Connection.findByParent(parent, "responses", { first: 1 }),
        Connection.findByParent(parent, "copies", { first: 1 }),
      ]);
    });
    expect(pages.map((p) => p.edges[0].node.id)).toEqual([
      fixtureId(21),
      fixtureId(11),
    ]);
    expect(sql).toHaveLength(2);
  });

  it("intersects the parent and service constraints even without batching", async () => {
    const pages = await run(() =>
      Promise.all(
        [1, 2].map((id) =>
          Connection.findByParent(
            getParent(id),
            "responses",
            { first: 1 },
            {
              where: { parent: fixtureId(1), visible: true },
              refresh: true,
            },
          ),
        ),
      ),
    );
    expect(pages[0].edges[0].node.id).toBe(fixtureId(15));
    expect(pages[1].edges).toEqual([]);
    expect(sql).toHaveLength(2);
  });

  it("batches equivalent collection and service scopes without mixing unrestricted reads", async () => {
    await run(async () => {
      const a = getParent(1);
      const b = getParent(2);
      const args = { first: 2 };
      const [visible, other, all] = await Promise.all([
        Connection.findByParent(a, "visibleResponses", args),
        Connection.findByParent(b, "responses", args, {
          where: { visible: true },
        }),
        Connection.findByParent(a, "responses", args),
      ]);
      expect(visible.edges.map((e) => e.node.id)).toEqual([
        fixtureId(15),
        fixtureId(13),
      ]);
      expect(other.edges[0].node.id).toBe(fixtureId(21));
      expect(all.edges[1].node.id).toBe(fixtureId(14));
      expect(sql).toHaveLength(2);
      const counts = await Promise.all(
        [a, b].map((p) =>
          Connection.countByParent(p, "visibleResponses", {
            filter: { body: "fix" },
          }),
        ),
      );
      expect(counts.map((c) => c.count)).toEqual([3, 1]);
      expect(sql).toHaveLength(3);
      expect(
        await Connection.findByParent(a, "visibleResponses", args, {
          refresh: true,
        }),
      ).toEqual(visible);
      expect(
        await Connection.countByParent(
          a,
          "visibleResponses",
          {},
          { where: { visible: false } },
        ),
      ).toMatchObject({ count: 0 });
    });
  });

  it("batches bounded counts, including repeated and empty parents", async () => {
    await run(async () => {
      const counts = await Promise.all(
        [1, 2, 3, 1].map((id) =>
          Connection.countByParent(getParent(id), "responses", {
            query: "fix",
            filter: { visible: true },
          }),
        ),
      );
      expect(counts.map((c) => c.count)).toEqual([3, 1, 0, 3]);
      expect(sql).toHaveLength(1);
      expect(sql[0]).toMatch(/join lateral .*limit 10001/i);
    });
  });

  it("counts each child only once when multiple joined rows match", async () => {
    await run(async () => {
      const options = { where: { responses: { body: "test" } } };
      const parents = [getParent(1), getParent(2)];
      const pages = await Promise.all(
        parents.map((parent) =>
          Connection.findByParent(parent, "responses", { first: 1 }, options),
        ),
      );
      expect(pages.map((p) => p.pageInfo.hasNextPage)).toEqual([true, false]);
      const counts = await Promise.all(
        parents.map((parent) =>
          Connection.countByParent(parent, "responses", {}, options),
        ),
      );
      expect(counts.map((c) => c.count)).toEqual([2, 1]);
    });
  });

  it("ignores ORM filters but keeps collection where on individual and batched reads", async () => {
    await run(async () => {
      const em = app.get(EntityManager).getContext();
      em.addFilter({ name: "onlyFix", entity: Comment, cond: { body: "fix" } });
      em.addFilter({
        name: "byBody",
        entity: Comment,
        default: false,
        cond: ({ body }) => ({ body }),
      });
      const parents = [getParent(1), getParent(2)];
      const page = (parent: Comment) =>
        Connection.findByParent(parent, "visibleResponses", { first: 1 });
      const count = (parent: Comment) =>
        Connection.countByParent(parent, "visibleResponses", {});
      const pages = await Promise.all(parents.map(page));
      const totals = await Promise.all(parents.map(count));
      expect(pages.map((p) => p.edges[0]?.node.id)).toEqual(
        [15, 21].map(fixtureId),
      );
      expect(totals.map((c) => c.count)).toEqual([4, 1]);
      expect(sql).toHaveLength(2);
      for (const statement of sql) {
        expect(statement).toMatch(/join lateral/i);
      }
      expect(await page(parents[0])).toEqual(pages[0]);
      expect(await count(parents[0])).toEqual(totals[0]);
    });
  });

  it("leaves ordinary where constraints unbatched", async () => {
    const pages = await run(() =>
      Promise.all(
        [1, 2].map((id) =>
          Connection.find({ first: 1 }, { where: { parent: fixtureId(id) } }),
        ),
      ),
    );
    expect(pages.map((page) => page.edges[0].node.id)).toEqual([
      fixtureId(15),
      fixtureId(21),
    ]);
    expect(sql).toHaveLength(2);
    for (const statement of sql) {
      expect(statement).toContain("limit");
      expect(statement).not.toContain("row_number");
    }
  });

  it("uses the transactional manager for nested pages and restores the request after rollback", async () => {
    await run(async () => {
      const em = app.get(EntityManager);
      const request = RequestContext.getOrThrow(EntityManager);
      const parents = [getParent(1), getParent(2)];
      const pages = () =>
        Promise.all(
          parents.map((parent) =>
            Connection.findByParent(parent, "responses", {
              first: 1,
              query: "temporary",
            }),
          ),
        );
      const counts = async () =>
        (
          await Promise.all(
            parents.map((parent) =>
              Connection.countByParent(parent, "responses", {
                query: "temporary",
              }),
            ),
          )
        ).map((c) => c.count);
      expect(em.getContext()).toBe(request);
      const rollback = new Error("rollback");
      await expect(
        em.transactional(async (tx) => {
          expect(RequestContext.get(EntityManager)).toBe(request);
          expect(em.getContext()).toBe(tx);
          expect(tx).not.toBe(request);
          tx.create(Comment, {
            id: fixtureId(999),
            body: "temporary",
            visible: true,
            parent: parents[0].id,
            original: null,
            createdAt: new Date(0),
          });
          await tx.flush();
          const [first, second] = await pages();
          expect(first.edges[0]?.node.id).toBe(fixtureId(999));
          expect(second.edges).toHaveLength(0);
          expect(await counts()).toEqual([1, 0]);
          throw rollback;
        }),
      ).rejects.toBe(rollback);
      expect(em.getContext()).toBe(request);
      expect((await pages()).map((page) => page.edges.length)).toEqual([0, 0]);
      expect(await counts()).toEqual([0, 0]);
    });
  });

  it("rejects queued reads when a manually bound fork is replaced", async () => {
    await run(async () => {
      const orm = app.get(MikroORM);
      RequestContext.set(EntityManager, orm.em.fork());
      const pending = Connection.findByParent(getParent(1), "responses", {
        first: 1,
      });
      RequestContext.set(EntityManager, orm.em.fork());
      await expect(pending).rejects.toThrow("Database context changed");
    });
    expect(sql).toHaveLength(0);
  });

  it("rejects queued reads if the session changes before dispatch", async () => {
    await run(async () => {
      const pending = Connection.findByParent(getParent(1), "responses", {
        first: 1,
      });
      const em = app.get(MikroORM).em;
      // eslint-disable-next-line nest-boot/database-no-session-context-mutation -- Simulate invalidation while a read is queued.
      em.setSessionContext({ variables: { "app.test": "changed" } });
      await expect(pending).rejects.toThrow("Database context changed");
    });
    expect(sql).toHaveLength(0);
  });
});
