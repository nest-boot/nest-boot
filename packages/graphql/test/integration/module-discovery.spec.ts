import {
  Field,
  GraphQLModule,
  GraphQLSchemaHost,
  ObjectType,
  Query,
  Resolver,
} from "@nest-boot/graphql";
import { Global, Module } from "@nestjs/common";
import { Test } from "@nestjs/testing";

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

@Global()
@Module({
  imports: [GraphQLModule.forFeature({ types: [AuditEntry] })],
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
    } finally {
      await module.close();
    }
  },
);
