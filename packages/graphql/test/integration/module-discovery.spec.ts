import {
  createUnionType,
  describeEnumType,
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
  INFO = "INFO",
  WARNING = "WARNING",
}

describeEnumType(Level, {
  name: "Level",
  description: "Audit severity.",
  valuesMap: {
    INFO: { description: "Informational event." },
    WARNING: { description: "Potential issue." },
  },
});

@Global()
@Module({
  imports: [
    GraphQLModule.forFeature({
      types: [AuditResult, Level],
      enums: [Level],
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

it.each([false, true])(
  "discovers resolvers and feature types from the application (audit enabled: %s)",
  async (internal) => {
    const module = await Test.createTestingModule({
      imports: [
        CatalogModule,
        ...(internal ? [AuditModule] : []),
        GraphQLModule.forRoot({ autoSchemaFile: true }),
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
          "INFO",
          "WARNING",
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
