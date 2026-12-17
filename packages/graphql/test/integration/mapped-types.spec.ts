import {
  Args,
  ArgsType,
  Directive,
  Extensions,
  Field,
  getFieldsAndDecoratorForType,
  GraphQLModule,
  GraphQLSchemaHost,
  ID,
  InputType,
  Int,
  InterfaceType,
  IntersectionType,
  ObjectType,
  OmitType,
  PartialType,
  PickType,
  Query,
  ResolveField,
  Resolver,
  UseFieldMiddleware,
} from "@nest-boot/graphql";
import { Test, type TestingModule } from "@nestjs/testing";
import {
  graphql,
  type GraphQLSchema,
  isInputObjectType,
  isObjectType,
} from "graphql";

@InputType()
class Profile {
  @Field(() => ID)
  id!: string;

  @Field(() => String)
  name = "anonymous";

  @Field(() => Boolean, { defaultValue: true })
  visible!: boolean;

  @Field(() => String)
  internal!: string;
}

@InputType()
class ProfilePatch extends PartialType(
  OmitType(Profile, ["internal"] as const),
  {
    omitDefaultValues: true,
  },
) {}

const Identity = PickType(Profile, ["id"] as const);

@InputType()
class UpdateProfile extends IntersectionType(Identity, ProfilePatch) {}

@InputType()
class UpdateProfileReversed extends IntersectionType(ProfilePatch, Identity) {}

@ArgsType()
class PageArgs {
  @Field(() => Int, { name: "first", nullable: true })
  limit?: number;
}

class Page extends PageArgs {}

@ArgsType()
class SearchArgs extends Page {
  @Field(() => String)
  @Directive("@search")
  term!: string;
}

@Resolver()
class ProfileResolver {
  @Query(() => String)
  search(@Args({ type: () => SearchArgs }) args: SearchArgs) {
    return [args.term, args.limit].join("/");
  }
}

describe("Mapped input types", () => {
  let module: TestingModule;
  let schema: GraphQLSchema;
  beforeAll(async () => {
    module = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRoot({ autoSchemaFile: true }),
        GraphQLModule.forFeature({
          types: [UpdateProfile, UpdateProfileReversed],
        }),
      ],
      providers: [ProfileResolver],
    }).compile();
    await module.init();
    schema = module.get(GraphQLSchemaHost).schema;
  });

  afterAll(async () => {
    await module.close();
  });

  it.each([UpdateProfile, UpdateProfileReversed])(
    "keeps the required ID in $name without restoring omitted fields or defaults",
    (input) => {
      const type = schema.getType(input.name);
      assert(isInputObjectType(type));
      const fields = type.getFields();
      expect(Object.keys(fields)).toEqual(["id", "name", "visible"]);
      expect(String(fields.id.type)).toBe("ID!");
      expect(String(fields.name.type)).toBe("String");
      expect(fields.name.defaultValue).toBeUndefined();
      expect(fields.visible.defaultValue).toBeUndefined();
    },
  );

  it("maps inherited arguments across a plain intermediate class", async () => {
    expect(
      await graphql({ schema, source: '{ search(term:"test", first:0) }' }),
    ).toEqual({ data: { search: "test/0" } });
  });
});

@InterfaceType()
class Label {
  @Field(() => String, { nullable: true })
  @Directive("@hidden")
  @Extensions({ sensitive: true })
  @UseFieldMiddleware(() => "hidden")
  title!: string | null;
}

@ObjectType()
class Entry extends Label {
  @Field(() => Int)
  position!: number;
}

@ObjectType()
class EntryLabel extends PickType(Entry, ["title"], ObjectType) {}

@ObjectType()
class VisibleLabel extends IntersectionType(EntryLabel, Label, ObjectType) {}

it("retains inherited policies in mapped output types", async () => {
  @Resolver(() => VisibleLabel)
  class LabelResolver {
    @Query(() => VisibleLabel)
    label() {
      return { title: "secret" };
    }
    @ResolveField(() => String, { nullable: true })
    title() {
      return "secret";
    }
  }
  const module = await Test.createTestingModule({
    imports: [GraphQLModule.forRoot({ autoSchemaFile: true })],
    providers: [LabelResolver],
  }).compile();
  try {
    await module.init();
    const schema = module.get(GraphQLSchemaHost).schema;
    const type = schema.getType("VisibleLabel");
    assert(isObjectType(type));
    const field = type.getFields().title;
    expect(String(field.type)).toBe("String");
    expect(field.extensions.sensitive).toBe(true);
    expect(field.astNode?.directives?.map((d) => d.name.value)).toEqual([
      "hidden",
    ]);
    expect(await graphql({ schema, source: "{ label { title } }" })).toEqual({
      data: { label: { title: "hidden" } },
    });
  } finally {
    await module.close();
  }
});

it("maps inherited fields according to the requested decorator", () => {
  const names = (
    type: new () => object,
    decorator: typeof ArgsType | typeof InterfaceType,
  ) => {
    return getFieldsAndDecoratorForType(type, { decorator }).fields.map(
      (field) => field.name,
    );
  };
  expect(names(SearchArgs, ArgsType)).toEqual(["limit", "term"]);
  expect(names(Label, InterfaceType)).toEqual(["title"]);
  class Plain {}
  expect(() => PartialType(Plain)).toThrow(/Unable to find fields.*Plain/);
});
