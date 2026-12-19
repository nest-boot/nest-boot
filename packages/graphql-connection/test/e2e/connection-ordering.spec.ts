import { EntitySchema, MikroORM, type Ref } from "@mikro-orm/core";
import { PgliteDriver } from "@mikro-orm/pglite";
import { BaseEntity } from "@nest-boot/database";
import {
  Args,
  GraphQLModule,
  GraphQLSchemaHost,
  HideField,
  ObjectType,
  Query,
  Resolver,
} from "@nest-boot/graphql";
import { Test } from "@nestjs/testing";
import * as fc from "fast-check";
import { graphql } from "graphql";

import {
  type ConnectionArgsInterface,
  ConnectionBuilder,
  type ConnectionBuildResult,
  ConnectionManager,
  type ConnectionResult,
  OrderDirection,
  orderDirectionEnum,
} from "../../src/index.js";
import { fixtureId } from "../fixture-id.js";

class Author extends BaseEntity {
  name!: string | null;
}

@ObjectType()
class Book extends BaseEntity {
  @HideField()
  author!: Ref<Author> | null;
}

let orm: MikroORM<PgliteDriver>;
beforeAll(async () => {
  orm = await MikroORM.init({
    driver: PgliteDriver,
    dbName: "memory://",
    entities: [
      new EntitySchema({
        class: Author,
        extends: BaseEntity,
        properties: { name: { type: "string", nullable: true } },
      }),
      new EntitySchema({
        class: Book,
        extends: BaseEntity,
        properties: {
          author: {
            kind: "m:1",
            entity: () => Author,
            ref: true,
            nullable: true,
          },
        },
      }),
    ],
  });
  await orm.schema.create();
  const em = orm.em.fork();
  await em.insertMany(
    Author,
    ["B", "A", null].map((name, i) => ({ id: fixtureId(i + 1), name })),
  );
  await em.insertMany(
    Book,
    [1, 2, 1, 3, 2, null].map((author, i) => ({
      id: fixtureId(i + 1),
      author: author === null ? null : fixtureId(author),
    })),
  );
});

afterAll(async () => {
  await orm?.close(true);
});

/**
 * Expose one connection per schema, with a fresh identity map for each page.
 * @param definition - Generated GraphQL connection types.
 * @param definition.Connection - Query result type.
 * @param definition.ConnectionArgs - Query arguments.
 * @returns A Nest module ready for initialization.
 */
async function createModule({
  Connection,
  ConnectionArgs,
}: ConnectionBuildResult<Book>) {
  @Resolver()
  class BookResolver {
    @Query(() => Connection)
    books(
      @Args({ type: () => ConnectionArgs }) args: ConnectionArgsInterface<Book>,
    ) {
      return new ConnectionManager(orm.em.fork()).find(
        Connection,
        args,
        args.first ? { fields: ["id"] } : undefined,
      );
    }
  }

  return await Test.createTestingModule({
    imports: [
      GraphQLModule.forFeature({ enums: [orderDirectionEnum] }),
      GraphQLModule.forRoot({ autoSchemaFile: true }),
    ],
    providers: [BookResolver],
  }).compile();
}

it("keeps default ID pagination without publishing an empty order enum", async () => {
  const module = await createModule(
    new ConnectionBuilder(Book)
      .addField({ field: "id", type: "string", sortable: false })
      .build(),
  );
  try {
    await module.init();
    const schema = module.get(GraphQLSchemaHost).schema;
    const args = schema
      .getQueryType()
      ?.getFields()
      .books.args.map((arg) => arg.name);
    expect(args).toContain("first");
    expect(args).not.toContain("orderBy");
    expect(schema.getType("BookOrderField")).toBeUndefined();
    let after: string | null = null;
    for (const id of [6, 5]) {
      const result = await graphql({
        schema,
        source:
          "query ($after: String) { books(first: 1, after: $after) { edges { node { id } cursor } } }",
        variableValues: { after },
      });
      expect(result.errors).toBeUndefined();
      const { edges } = result.data?.books as ConnectionResult<Book>;
      expect(edges.map(({ node }) => node.id)).toEqual([fixtureId(id)]);
      after = edges[0].cursor;
    }
  } finally {
    await module.close();
  }
});

it("traverses a Ref sort path exactly once per book, including ties and nulls", async () => {
  const module = await createModule(
    new ConnectionBuilder(Book)
      .addField({
        field: "author_name",
        type: "string",
        replacement: "author.name",
        sortable: true,
      })
      .build(),
  );
  try {
    await module.init();
    const schema = module.get(GraphQLSchemaHost).schema;
    const execute = vi.spyOn(orm.em.getConnection(), "execute");
    // A missing author and an author without a name share the same null sort key.
    const ascending = [2, 5, 1, 3, 4, 6].map(fixtureId);
    await fc.assert(
      fc.property(
        fc.constantFrom(OrderDirection.ASC, OrderDirection.DESC),
        fc.boolean(),
        fc.integer({ min: 1, max: 4 }),
        async (direction, backward, size) => {
          const expected =
            direction === OrderDirection.ASC
              ? ascending
              : ascending.toReversed();
          const ids: string[] = [];
          let cursor: string | null = null;
          for (let page = 0; page < Math.ceil(expected.length / size); page++) {
            execute.mockClear();
            const result = await graphql({
              schema,
              source: `query ($cursor: String) {
              books(${backward ? "last" : "first"}: ${size}, ${backward ? "before" : "after"}: $cursor,
                orderBy: { field: AUTHOR_NAME, direction: ${direction} }) {
                edges { node { id } }
                pageInfo { startCursor endCursor hasNextPage hasPreviousPage }
              }
            }`,
              variableValues: { cursor },
            });
            expect(result.errors).toBeUndefined();
            expect(execute).toHaveBeenCalledTimes(1);
            const { edges, pageInfo } = result.data
              ?.books as ConnectionResult<Book>;
            const rows = edges.map(({ node }) => node.id);
            if (backward) {
              ids.unshift(...rows);
            } else {
              ids.push(...rows);
            }
            cursor = backward ? pageInfo.startCursor : pageInfo.endCursor;
            expect(
              backward ? pageInfo.hasPreviousPage : pageInfo.hasNextPage,
            ).toBe(ids.length < expected.length);
          }
          expect(ids).toEqual(expected);
        },
      ),
      {
        numRuns: 16,
        examples: [
          [OrderDirection.ASC, false, 1],
          [OrderDirection.ASC, true, 2],
          [OrderDirection.DESC, false, 2],
          [OrderDirection.DESC, true, 1],
        ],
      },
    );
  } finally {
    vi.restoreAllMocks();
    await module.close();
  }
});
