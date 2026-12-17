import {
  createUnionType,
  Field,
  GraphQLModule,
  GraphQLSchemaHost,
  ObjectType,
  Query,
  Resolver,
} from "@nest-boot/graphql";
import { Global, Module } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { isEnumType } from "graphql";

@ObjectType()
class AuditEntry {
  @Field(() => String)
  action!: string;
}

@Resolver()
class AuditResolver {
  @Query(() => String)
  audit() {
    return "internal";
  }
}

const AuditResult = createUnionType({
  name: "AuditResult",
  types: () => [AuditEntry] as const,
  directives: ["@internal"],
});
enum Level {
  Info,
  Warning,
}

@Global()
@Module({
  imports: [
    GraphQLModule.forFeature({
      types: [AuditResult, Level],
      enums: [{ name: "Level", type: Level }],
    }),
  ],
  providers: [AuditResolver],
})
class AuditModule {}

@Resolver()
class CatalogResolver {
  @Query(() => String)
  catalog() {
    return "public";
  }
}

@Module({ providers: [CatalogResolver] })
class CatalogModule {}

@Module({ imports: [CatalogModule, AuditModule] })
class AdminModule {}

it.each([
  { include: CatalogModule, internal: false },
  { include: AdminModule, internal: true },
])(
  "limits resolvers and explicit types to the imports of $include.name",
  async ({ include, internal }) => {
    const module = await Test.createTestingModule({
      imports: [
        AuditModule,
        AdminModule,
        GraphQLModule.forRoot({ autoSchemaFile: true, include: [include] }),
      ],
    }).compile();
    try {
      await module.init();
      const schema = module.get(GraphQLSchemaHost).schema;
      const fields = schema.getQueryType()?.getFields();
      expect(fields?.catalog).toBeDefined();
      expect(Boolean(fields?.audit)).toBe(internal);
      expect(Boolean(schema.getType("AuditEntry"))).toBe(internal);
      expect(Boolean(schema.getType("AuditResult"))).toBe(internal);
      expect(Boolean(schema.getType("Level"))).toBe(internal);
      if (internal) {
        const level = schema.getType("Level");
        assert(isEnumType(level));
        expect(level.getValues().map((item) => item.name)).toEqual([
          "Info",
          "Warning",
        ]);
        expect(
          schema.getType("AuditResult")?.astNode?.directives?.[0].name.value,
        ).toBe("internal");
      }
    } finally {
      await module.close();
    }
  },
);
