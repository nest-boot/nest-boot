import {
  Collection,
  EntityManager,
  EntitySchema,
  MikroORM,
  type Ref,
} from "@mikro-orm/core";
import { PgliteDriver } from "@mikro-orm/pglite";
import { BaseEntity } from "@nest-boot/database";
import { RequestContext } from "@nest-boot/request-context";

import { ConnectionBuilder } from "../../src/index.js";
import { fixtureId } from "../fixture-id.js";

class Shelf extends BaseEntity {
  novels = new Collection<Novel>(this);
}
class Publication extends BaseEntity {
  shelf!: Ref<Shelf>;
}
class Novel extends Publication {}
class Magazine extends Publication {}

const shelfSchema = new EntitySchema({
  class: Shelf,
  extends: BaseEntity,
  properties: {
    novels: { kind: "1:m", entity: () => Novel, mappedBy: "shelf" },
  },
});
const publicationSchema = new EntitySchema({
  class: Publication,
  extends: BaseEntity,
  discriminatorColumn: "kind",
  properties: {
    shelf: { kind: "m:1", entity: () => Shelf, ref: true },
  },
});
const novelSchema = new EntitySchema<Novel, Publication>({
  class: Novel,
  extends: Publication,
  discriminatorValue: "novel",
});
const magazineSchema = new EntitySchema<Magazine, Publication>({
  class: Magazine,
  extends: Publication,
  discriminatorValue: "magazine",
});
const { Connection } = new ConnectionBuilder(Novel).build();

describe("single-table inheritance in nested connections", () => {
  let orm: MikroORM<PgliteDriver>;
  const queries: string[] = [];

  beforeAll(async () => {
    orm = await MikroORM.init({
      driver: PgliteDriver,
      dbName: "memory://",
      entities: [shelfSchema, publicationSchema, novelSchema, magazineSchema],
      debug: true,
      logger: (message) => {
        if (/from "publication"/i.test(message)) {
          queries.push(message);
        }
      },
    });
    await orm.schema.create();
    const em = orm.em.fork();
    for (const id of [1, 2]) {
      const shelf = em.create(Shelf, { id: fixtureId(id) });
      if (id === 1) {
        em.create(Novel, { shelf, id: fixtureId(11) });
        em.create(Novel, { shelf, id: fixtureId(12) });
      }
      // A sibling subtype sorts ahead of both novels and must not consume the limit.
      em.create(Magazine, { shelf, id: fixtureId(id * 10 + 9) });
    }
    await em.flush();
  });

  afterAll(async () => {
    await orm.close(true);
  });

  it.each(["page", "count"])(
    "batches each %s with the discriminator applied before the limit",
    async (operation) => {
      await RequestContext.run(
        async () => {
          const em = orm.em.fork();
          RequestContext.set(EntityManager, em);
          const shelves = [1, 2].map((id) =>
            em.getReference(Shelf, fixtureId(id)),
          );
          const read = async (shelf: Shelf) => {
            if (operation === "count") {
              return (await Connection.countByParent(shelf, "novels", {}))
                .count;
            }
            const page = await Connection.findByParent(shelf, "novels", {
              first: 1,
            });
            return [
              page.edges.map(({ node }) => node.id),
              page.pageInfo.hasNextPage,
            ];
          };
          const single = [await read(shelves[0]), await read(shelves[1])];
          expect(single).toEqual(
            operation === "count"
              ? [2, 0]
              : [
                  [[fixtureId(12)], true],
                  [[], false],
                ],
          );
          queries.length = 0;
          expect(await Promise.all(shelves.map(read))).toEqual(single);
          expect(queries).toHaveLength(1);
          expect(queries[0]).toMatch(/join lateral/i);
        },
        { type: "test" },
      );
    },
  );
});
