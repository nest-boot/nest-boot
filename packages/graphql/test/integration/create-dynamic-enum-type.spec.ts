import { Test } from "@nestjs/testing";
import { isEnumType } from "graphql";

import {
  createDynamicEnumType,
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
  Query,
  Resolver,
  TypeMetadataStorage,
} from "../../src/index.js";

const [OwnerType, setOwnerTypeMembers] = createDynamicEnumType({
  name: "OwnerType",
  description: "Resources that can own a record.",
});
const issue = { name: "ISSUE", value: "Issue", description: "An issue." };
const project = {
  name: "PROJECT",
  value: "Project",
  description: "A project.",
};

@Resolver()
class OwnerResolver {
  @Query(() => OwnerType, { description: "Owner of the record." })
  owner() {
    return "Issue";
  }
}

it("replaces members and descriptions for later schemas with one registration", async () => {
  const module = await Test.createTestingModule({
    imports: [GraphQLSchemaBuilderModule],
  }).compile();
  try {
    const factory = module.get(GraphQLSchemaFactory);
    const build = async () => {
      const schema = await factory.create([OwnerResolver]);
      const type = schema.getType("OwnerType");
      assert(isEnumType(type));
      return type;
    };
    setOwnerTypeMembers([issue, project]);
    const first = await build();
    setOwnerTypeMembers([{ ...issue, description: "Updated." }]);
    const second = await build();
    expect(second.getValue("ISSUE")?.description).toBe("Updated.");
    expect(() => second.parseValue("PROJECT")).toThrow();
    expect(first.parseValue("PROJECT")).toBe("Project");
    expect(first.getValue("ISSUE")?.description).toBe("An issue.");

    setOwnerTypeMembers([]);
    expect(Object.keys(OwnerType)).toEqual([]);
    setOwnerTypeMembers([project]);
    expect((await build()).serialize("Project")).toBe("PROJECT");
    expect(
      TypeMetadataStorage.getEnumsMetadata().filter(
        ({ ref }) => ref === OwnerType,
      ),
    ).toHaveLength(1);
  } finally {
    await module.close();
  }
});

it("keeps the previous members if a replacement is invalid", () => {
  setOwnerTypeMembers([issue]);
  expect(() => {
    setOwnerTypeMembers([project, project]);
  }).toThrow("Duplicate OwnerType enum value: PROJECT");
  for (const name of ["bad-key", "null", "__reserved"]) {
    expect(() => {
      setOwnerTypeMembers([project, { ...issue, name }]);
    }).toThrow();
  }
  expect(OwnerType).toEqual({ ISSUE: "Issue" });
});
