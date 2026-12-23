import { EntitySchema } from "@mikro-orm/core";
import { PgliteDriver } from "@mikro-orm/pglite";
import { BaseEntity, DatabaseModule } from "@nest-boot/database";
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

import {
  type ConnectionArgsInterface,
  ConnectionBuilder,
  type ConnectionBuildResult,
  GraphQLConnectionModule,
} from "../../src/index.js";

@ObjectType()
class Article extends BaseEntity {
  @HideField()
  sortTitle!: string;

  @HideField()
  precise!: Date;

  @HideField()
  rawPrecision!: Date;

  @HideField()
  declaredPrecision!: Date;

  @HideField()
  dueDate!: string;

  @HideField()
  body!: string;

  @HideField()
  computed!: string;

  @HideField()
  transient!: string;

  @HideField()
  parent!: Article | null;
}

const article = new EntitySchema({
  class: Article,
  extends: BaseEntity,
  properties: {
    sortTitle: { type: "string" },
    precise: { type: "datetime", length: 6 },
    declaredPrecision: { type: "datetime", precision: 5 },
    rawPrecision: {
      type: "datetime",
      columnType: "timestamp (4) with time zone",
    },
    dueDate: { type: "date" },
    body: { type: "string", lazy: true },
    computed: { type: "string", formula: () => "lower(body)" },
    transient: { type: "string", persist: false },
    parent: { kind: "m:1", entity: () => Article, nullable: true },
  },
});

const byTitle = new ConnectionBuilder(Article)
  .addField({
    field: "due_date",
    replacement: "dueDate",
    type: "date",
    sortable: true,
  })
  .addField({
    field: "created_at",
    replacement: "createdAt",
    type: "datetime",
    sortable: true,
  })
  .addField({
    field: "sort_title",
    replacement: "sortTitle",
    type: "string",
    sortable: true,
  })
  .addField({ field: "body", type: "string", filterable: true })
  .build();

/**
 * @param definition - The only connection exposed by this schema.
 * @param lazyTitle - Change the final mapping after discovery in just this app.
 * @returns A test application ready to build its schema.
 */
async function compile(
  definition: ConnectionBuildResult<Article>,
  lazyTitle = false,
) {
  @Resolver()
  class ArticleResolver {
    @Query(() => definition.Connection)
    articles(
      @Args({ type: () => definition.ConnectionArgs })
      args: ConnectionArgsInterface<Article>,
    ) {
      return definition.Connection.find(args);
    }
  }

  return await Test.createTestingModule({
    imports: [
      GraphQLConnectionModule,
      GraphQLModule.forRoot({ autoSchemaFile: true }),
      DatabaseModule.forRoot({
        driver: PgliteDriver,
        dbName: "memory://",
        entities: [article],
        healthCheck: false,
        discovery: {
          afterDiscovered(metadata) {
            metadata.get(Article).properties.sortTitle.lazy = lazyTitle;
          },
        },
      }),
    ],
    providers: [ArticleResolver],
  }).compile();
}

it.each(["body", "computed", "transient", "parent", "unmapped"] as const)(
  "fails startup before a query can order by Article.%s",
  async (field) => {
    const definition = new ConnectionBuilder(Article)
      // Dynamic configurations may also reference relations or missing properties.
      .addField({ field: field as never, type: "string", sortable: true })
      .build();
    const app = await compile(definition);
    try {
      await expect(app.init()).rejects.toThrow(`Article.${field}`);
    } finally {
      await app.close();
    }
  },
);

it("uses each application's final mapping and allows lazy filters and inherited scalar orders", async () => {
  const valid = await compile(byTitle);
  try {
    await valid.init();
    const invalid = await compile(byTitle, true);
    try {
      await expect(invalid.init()).rejects.toThrow(
        /Article\.sortTitle.*sortable/,
      );
      expect(
        valid.get(GraphQLSchemaHost).schema.getType("ArticleOrderField"),
      ).toBeDefined();
    } finally {
      await invalid.close();
    }
  } finally {
    await valid.close();
  }
});

it("rejects calendar ordering on a text column at startup", async () => {
  const invalid = new ConnectionBuilder(Article)
    .addField({
      field: "sort_title",
      replacement: "sortTitle",
      type: "date",
      sortable: true,
    })
    .build();
  const app = await compile(invalid);
  try {
    await expect(app.init()).rejects.toThrow(/Article\.sortTitle.*date/);
  } finally {
    await app.close();
  }
});

it.each(["precise", "rawPrecision", "declaredPrecision"] as const)(
  "rejects sub-millisecond ordering on %s at startup",
  async (replacement) => {
    const definition = new ConnectionBuilder(Article)
      .addField({
        field: "precise",
        replacement,
        type: "datetime",
        sortable: true,
      })
      .build();
    const app = await compile(definition);
    try {
      await expect(app.init()).rejects.toThrow(
        new RegExp(`Article[.]${replacement}.*millisecond`),
      );
    } finally {
      await app.close();
    }
  },
);
