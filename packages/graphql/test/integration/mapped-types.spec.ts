import {
  Args,
  ArgsType,
  Field,
  GraphQLModule,
  GraphQLSchemaHost,
  ID,
  InputType,
  Int,
  IntersectionType,
  OmitType,
  PartialType,
  PickType,
  Query,
  Resolver,
} from "@nest-boot/graphql";
import { Test, type TestingModule } from "@nestjs/testing";
import { graphql, type GraphQLSchema, isInputObjectType } from "graphql";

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
