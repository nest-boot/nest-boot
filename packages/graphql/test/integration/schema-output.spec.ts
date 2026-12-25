import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  Args,
  describeEnumType,
  Directive,
  Field,
  GraphQLModule,
  GraphQLSchemaHost,
  InputType,
  ObjectType,
  Query,
  Resolver,
} from "@nest-boot/graphql";
import { Test } from "@nestjs/testing";
import {
  graphql,
  type GraphQLSchema,
  isEnumType,
  isObjectType,
  printSchema,
} from "graphql";

enum Status {
  DRAFT = "DRAFT",
  PUBLIC = "PUBLIC",
}

describeEnumType(Status, {
  name: "Status",
  description: "Publication status.",
  directives: ["@catalog"],
  valuesMap: {
    DRAFT: { description: "Unpublished article.", directives: ["@internal"] },
    PUBLIC: { description: "Published article." },
  },
});

@InputType()
class Filter {
  @Field(() => Status, { defaultValue: "PUBLIC" })
  status!: Status;
}

@ObjectType({ isAbstract: true })
@Directive("@resource")
class Resource {
  @Field(() => String)
  @Directive(["@redact", "@audit"])
  label!: string;

  // Both pairs used to produce the same concatenated key: @auditmetadata.
  @Field(() => String)
  @Directive("@audit")
  metadata!: string;

  @Field(() => String)
  @Directive(["@auditmeta", "@auditmeta"])
  data!: string;
}

@ObjectType()
class Article extends Resource {}

@Resolver()
class ArticleResolver {
  @Query(() => Article)
  article(
    @Args("status", { type: () => Status, defaultValue: Status.DRAFT })
    status: Status,
    @Args("filter", { type: () => Filter, defaultValue: {} }) filter: Filter,
  ) {
    return { label: [status, filter.status].join("/") };
  }
}

it("writes the transformed schema once and preserves enum defaults and inherited directives", async () => {
  const directory = await mkdtemp(join(tmpdir(), "nest-boot-schema-"));
  const path = join(directory, "generated", "api", "schema.gql");
  const transform = vi.fn((schema: GraphQLSchema) => {
    const query = schema.getQueryType();
    assert(query);
    query.getFields().article.description = "Transformed article";
    return schema;
  });
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({
        autoSchemaFile: path,
        transformSchema: transform,
      }),
      GraphQLModule.forFeature({
        enums: [Status],
      }),
    ],
    providers: [ArticleResolver],
  }).compile();
  try {
    await module.init();
    const schema = module.get(GraphQLSchemaHost).schema;
    const sdl = await readFile(path, "utf8");
    expect(transform).toHaveBeenCalledOnce();
    expect(sdl).toContain(printSchema(schema));
    expect(sdl).toContain("Transformed article");
    expect(sdl).toContain("status: Status! = DRAFT");
    expect(sdl).toContain("status: Status! = PUBLIC");
    expect(await graphql({ schema, source: "{ article { label } }" })).toEqual({
      data: { article: { label: "DRAFT/PUBLIC" } },
    });
    const article = schema.getType("Article");
    const status = schema.getType("Status");
    assert(isObjectType(article) && isEnumType(status));
    expect(article.astNode?.directives?.[0].name.value).toBe("resource");
    expect(
      article
        .getFields()
        .label.astNode?.directives?.map((item) => item.name.value),
    ).toEqual(["redact", "audit"]);
    expect(
      article.getFields().data.astNode?.directives?.map((d) => d.name.value),
    ).toEqual(["auditmeta"]);
    expect(status.astNode?.directives?.[0].name.value).toBe("catalog");
    expect(status.getValue("DRAFT")?.astNode?.directives?.[0].name.value).toBe(
      "internal",
    );
  } finally {
    await module.close();
    await rm(directory, { recursive: true, force: true });
  }
});
