// Adapted from the upstream default-value and OneOf input suites.
import {
  Args,
  Directive,
  Field,
  GraphQLModule,
  GraphQLSchemaHost,
  InputType,
  Int,
  Query,
  Resolver,
} from "@nest-boot/graphql";
import { Test, type TestingModule } from "@nestjs/testing";
import { graphql, type GraphQLSchema, isInputObjectType } from "graphql";

@InputType()
class Selection {
  @Field(() => String, { name: "alias", nullable: true })
  handle?: string;
}

@InputType()
@Directive("@oneOf")
class Contact extends Selection {
  @Field(() => String, { name: "address", nullable: true })
  @Directive("@sensitive")
  declare handle?: string;

  @Field(() => String, { nullable: true })
  phone?: string;
}

@InputType()
class Range {
  @Field(() => Date)
  from = new Date("2024-01-01T00:00:00Z");

  @Field(() => [Int])
  days: number[] = [];
}

@Resolver()
class Calendar {
  @Query(() => String)
  recipient(@Args("contact", { type: () => Contact }) contact: Contact) {
    return contact.handle ?? contact.phone;
  }

  @Query(() => [String])
  dates(
    @Args("ranges", { type: () => [Range], defaultValue: [new Range(), {}] })
    ranges: Range[],
  ) {
    return ranges.map(({ from, days }) => {
      from.setUTCDate(from.getUTCDate() + 1);
      days.push(from.getUTCDate());
      return days.join(",");
    });
  }
}

let module: TestingModule;
let schema: GraphQLSchema;
beforeAll(async () => {
  module = await Test.createTestingModule({
    imports: [GraphQLModule.forRoot({ autoSchemaFile: true })],
    providers: [Calendar],
  }).compile();
  await module.init();
  schema = module.get(GraphQLSchemaHost).schema;
});
afterAll(async () => {
  await module.close();
});

it("keeps mutable nested defaults local to the argument and operation", async () => {
  for (const source of [
    "{ dates }",
    "{ dates(ranges:[{},{}]) }",
    "{ dates }",
  ]) {
    expect(await graphql({ schema, source })).toEqual({
      data: { dates: ["2", "2"] },
    });
  }
});

it("validates @oneOf on the renamed fields of an inherited input", async () => {
  const type = schema.getType("Contact");
  assert(isInputObjectType(type));
  expect(type.isOneOf).toBe(true);
  expect(type.getFields().alias).toBeUndefined();
  expect(type.getFields().address.astNode?.directives?.[0].name.value).toBe(
    "sensitive",
  );
  expect(
    await graphql({
      schema,
      source: '{ recipient(contact:{address:"email"}) }',
    }),
  ).toEqual({ data: { recipient: "email" } });
  const invalid = await graphql({
    schema,
    source: '{ recipient(contact:{address:"email", phone:"123"}) }',
  });
  expect(invalid.errors?.[0].message).toContain("exactly one");
});

it("keeps memoized field defaults independent for each item of a variable", async () => {
  const source = "query ($ranges: [Range!]!) { dates(ranges: $ranges) }";
  const variableValues = { ranges: [{}, {}] };
  for (let i = 0; i < 2; i++) {
    expect(await graphql({ schema, source, variableValues })).toEqual({
      data: { dates: ["2", "2"] },
    });
  }
});
