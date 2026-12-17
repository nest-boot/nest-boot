import { MapperKind, mapSchema } from "@graphql-tools/utils";
import {
  Args,
  GraphQLModule,
  GraphQLSchemaHost,
  Int,
  Query,
  Resolver,
  setFieldCostReservationHandler,
  withFieldArgsTransform,
} from "@nest-boot/graphql";
import { Test } from "@nestjs/testing";
import { graphql } from "graphql/index.js";

it("uses the latest cost handler from the package entry before resolving a prepared field", async () => {
  const previous = vi.fn();
  const reserve = vi.fn();
  const resolve = vi.fn((limit: number) => String(limit));
  @Resolver()
  class ReportResolver {
    @Query(() => String)
    report(@Args("limit", { type: () => Int }) limit: number) {
      return resolve(limit);
    }
  }
  const module = await Test.createTestingModule({
    providers: [ReportResolver],
    imports: [
      GraphQLModule.forRoot({
        autoSchemaFile: true,
        transformSchema: (schema) =>
          mapSchema(schema, {
            [MapperKind.QUERY_ROOT_FIELD]: (field) =>
              withFieldArgsTransform(field, (args, info) => {
                setFieldCostReservationHandler(info, previous);
                setFieldCostReservationHandler(info, reserve);
                return { ...args, limit: 5 };
              }),
          }),
      }),
    ],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.init();
    const result = await graphql({
      schema: app.get(GraphQLSchemaHost).schema,
      source: "{ report(limit: 1) }",
    });
    expect(result).toEqual({ data: { report: "5" } });
    expect(previous).not.toHaveBeenCalled();
    expect(reserve).toHaveBeenCalledExactlyOnceWith({ limit: 5 });
    expect(reserve).toHaveBeenCalledBefore(resolve);
  } finally {
    await app.close();
  }
});
