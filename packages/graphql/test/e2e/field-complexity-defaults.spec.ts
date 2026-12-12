import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { MapperKind, mapSchema } from "@graphql-tools/utils";
import { Test } from "@nestjs/testing";
import type { GraphQLSchema } from "graphql";
import { graphql, isObjectType, printSchema } from "graphql/index.js";

import {
  Field,
  GraphQLModule,
  GraphQLQueryFieldFeature,
  GraphQLSchemaHost,
  Mutation,
  ObjectType,
  Query,
  ResolveField,
  Resolver,
} from "../../src/index.js";

@Resolver()
class ReportQueries {
  @Query(() => PublishedReport, { name: "published" })
  published(): Promise<PublishedReport> {
    return Promise.resolve({ title: "Report" });
  }

  @Query(() => PublishedReport, { complexity: 0 })
  freeReport(): Promise<PublishedReport> {
    return this.published();
  }

  @Query(() => [PublishedReport])
  reports(): Promise<PublishedReport[]> {
    return this.published().then((report) => [report]);
  }

  @Query(() => ReportOwner)
  owner(): Promise<ReportOwner> {
    return Promise.resolve(new ReportOwner());
  }

  @Mutation(() => PublishedReport, { mutationComplexity: 7 })
  publishReport(): Promise<PublishedReport> {
    return this.published();
  }
}

@ObjectType({ isAbstract: true })
class BaseReport {
  static readonly complexity = () => 4;

  @Field(() => String)
  title!: string;
}

@ObjectType("Report")
class PublishedReport extends BaseReport {}

@ObjectType()
class FreeReport {
  static readonly complexity = 0;

  @Field(() => String)
  title!: string;
}

@ObjectType()
class ReportOwner {
  // eslint-disable-next-line nest-boot/graphql-field-config-from-types -- Exercise Nest's reflected return type.
  @Field()
  report!: PublishedReport;

  @Field(() => FreeReport)
  freeType!: FreeReport;

  @Field(() => PublishedReport, { complexity: 0 })
  freeField!: PublishedReport;

  @Field(() => PublishedReport, { complexity: 2 })
  overrideField!: PublishedReport;
}

@Resolver(() => ReportOwner)
class ReportOwnerResolver {
  @ResolveField()
  report(): Promise<PublishedReport> {
    return Promise.resolve(this.latestReport());
  }

  @ResolveField("latest", () => PublishedReport)
  latestReport(): PublishedReport {
    return { title: "Latest" };
  }

  @ResolveField(() => PublishedReport)
  freeField(): PublishedReport {
    return this.latestReport();
  }

  @ResolveField(() => PublishedReport, { complexity: 7 })
  overrideField(): PublishedReport {
    return this.latestReport();
  }
}

describe("field complexity defaults", () => {
  it("keeps explicitly undefined autoSchemaFile in schema-first mode", async () => {
    const module = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRoot({
          autoSchemaFile: undefined,
          typeDefs: "type Query { greeting: String }",
        }),
      ],
    }).compile();
    const app = module.createNestApplication({ logger: false });
    try {
      await app.init();
      expect(
        app.get(GraphQLSchemaHost).schema.getQueryType()?.getFields().greeting,
      ).toBeDefined();
    } finally {
      await app.close();
    }
  });
  it.each(["file", "memory"] as const)(
    "applies field features and application transforms before sorting in %s mode",
    async (mode) => {
      const directory = await mkdtemp(join(tmpdir(), "graphql-schema-"));
      const schemaFile = join(directory, "schema.gql");
      const prepare = vi.fn(async (args: Record<string, unknown>) => args);
      const prepareLatest = vi.fn(
        async (args: Record<string, unknown>) => args,
      );
      const feature: GraphQLQueryFieldFeature = {
        prepareArgs: (_field, name, parentType) => {
          if (parentType === "ReportOwner" && name === "latest") {
            return prepareLatest;
          }
          return name === "published" ? prepare : undefined;
        },
        configure(field, name) {
          if (name === "published") {
            return {
              ...field,
              description: "Published report from the root query feature.",
            };
          }
          return undefined;
        },
      };
      const transformSchema = vi.fn((schema: GraphQLSchema) => {
        expect(
          schema.getQueryType()?.getFields().published.extensions.complexity,
        ).toBe(BaseReport.complexity);
        const names = Object.keys(schema.getQueryType()?.getFields() ?? {});
        expect(names.indexOf("published")).toBeLessThan(
          names.indexOf("freeReport"),
        );
        return mapSchema(schema, {
          [MapperKind.OBJECT_FIELD]: (field, name, parentType) =>
            parentType === "ReportOwner" && name === "latest"
              ? {
                  ...field,
                  resolve: () => ({ title: "Runtime nested report" }),
                }
              : undefined,
          [MapperKind.QUERY_ROOT_FIELD]: (field, name) =>
            name === "published"
              ? {
                  ...field,
                  description:
                    (field.description ?? "") + " Application transform.",
                  resolve: () => ({ title: "Runtime report" }),
                }
              : undefined,
        });
      });
      const module = await Test.createTestingModule({
        imports: [
          GraphQLModule.forRoot({
            autoSchemaFile: mode === "file" ? schemaFile : true,
            transformResolvers: () => ({}),
            graphiql: false,
            transformSchema,
          }),
        ],
        providers: [
          ReportQueries,
          ReportOwnerResolver,
          { provide: GraphQLQueryFieldFeature, useValue: feature },
        ],
      }).compile();
      const app = module.createNestApplication({ logger: false });

      try {
        await app.init();
        const { schema } = app.get(GraphQLSchemaHost);
        const query = schema.getQueryType()?.getFields();
        expect(query?.published.extensions.complexity).toBe(
          BaseReport.complexity,
        );
        expect(query?.freeReport.extensions.complexity).toBe(0);
        expect(query?.reports.extensions.complexity).toBeUndefined();
        expect(query?.owner.extensions.complexity).toBeUndefined();
        expect(
          schema.getMutationType()?.getFields().publishReport.extensions,
        ).toMatchObject({
          complexity: BaseReport.complexity,
          mutationComplexity: 7,
        });
        expect(transformSchema).toHaveBeenCalledTimes(mode === "file" ? 2 : 1);
        expect(
          await graphql({
            schema,
            rootValue: { owner: {} },
            source: "{ published { title } owner { latest { title } } }",
          }),
        ).toEqual({
          data: {
            published: { title: "Runtime report" },
            owner: { latest: { title: "Runtime nested report" } },
          },
        });
        expect(prepare).toHaveBeenCalledOnce();
        expect(prepareLatest).toHaveBeenCalledOnce();
        expect(query?.published.description).toBe(
          "Published report from the root query feature. Application transform.",
        );
        const names = Object.keys(query ?? {});
        expect(names).toEqual([...names].sort());
        if (mode === "file") {
          expect(await readFile(schemaFile, "utf8")).toContain(
            printSchema(schema),
          );
        }

        const owner = schema.getType("ReportOwner");
        if (!isObjectType(owner)) {
          throw new Error("Expected a ReportOwner object type");
        }
        const fields = owner.getFields();
        expect(fields.report.extensions.complexity).toBe(BaseReport.complexity);
        expect(fields.freeType.extensions.complexity).toBe(0);
        expect(fields.freeField.extensions.complexity).toBe(0);
        expect(fields.overrideField.extensions.complexity).toBe(7);
        expect(fields.latest.extensions.complexity).toBe(BaseReport.complexity);
      } finally {
        await app.close();
        await rm(directory, { recursive: true, force: true });
      }
    },
  );
});
