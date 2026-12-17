import { AuthModule, mixinUser } from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";
import {
  GraphQLModule,
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
  ObjectType,
  Query,
  Resolver,
} from "@nest-boot/graphql";
import { ConnectionBuilder } from "@nest-boot/graphql-connection";
import { Test } from "@nestjs/testing";
import { type GraphQLSchema, isEnumType } from "graphql";

import { CUSTOM_VIEW_FEATURE_RESOURCES } from "../../src/custom-view.constants.js";
import { CustomViewModule } from "../../src/custom-view.module.js";
import {
  CustomViewResourceType,
  UserCustomViewResourceType,
  WorkspaceCustomViewResourceType,
} from "../../src/enums/custom-view-resource-type.enum.js";
import { CustomViewRegistryService } from "../../src/services/custom-view-registry.service.js";
import { describeViewResource } from "../../src/utils/describe-view-resource.util.js";

class Task extends mixinUser(BaseEntity) {}
const definition = new ConnectionBuilder(Task).build();

@ObjectType({ description: "Personal tasks." })
class TaskConnection extends definition.Connection {}

@ObjectType({ description: "Archived personal tasks." })
class ArchiveConnection extends definition.Connection {}

@ObjectType("Task", {
  description: "Another connection with the same resource key.",
})
class OtherTaskConnection extends definition.Connection {}

const task = describeViewResource(TaskConnection);
const archive = describeViewResource(ArchiveConnection);

@Resolver()
class ResourceResolver {
  @Query(() => CustomViewResourceType)
  resource() {
    return "TASK";
  }
}

const compile = (...resources: (typeof task)[]) =>
  Test.createTestingModule({
    imports: [
      CustomViewModule,
      GraphQLSchemaBuilderModule,
      GraphQLModule.forFeature({
        types: resources.some((resource) => resource.scope === "workspace")
          ? [UserCustomViewResourceType, WorkspaceCustomViewResourceType]
          : [UserCustomViewResourceType],
      }),
    ],
    providers: [
      { provide: CUSTOM_VIEW_FEATURE_RESOURCES, useValue: resources },
    ],
  })
    .overrideModule(AuthModule)
    .useModule(class MockAuthModule {})
    .compile();

it("rejects distinct connections with the same resource key", async () => {
  await expect(
    compile(task, describeViewResource(OtherTaskConnection)),
  ).rejects.toThrow("Duplicate custom view resource: TASK");
});

it("isolates user and workspace resource enums across applications", async () => {
  const first = await compile(task, { ...archive, scope: "workspace" });
  const second = await compile(archive);
  try {
    const members = (schema: GraphQLSchema, name: string) => {
      const type = schema.getType(name);
      assert(isEnumType(type));
      return type.getValues().map((member) => member.name);
    };
    const a = await first.get(GraphQLSchemaFactory).create([ResourceResolver]);
    const b = await second.get(GraphQLSchemaFactory).create([ResourceResolver]);
    expect(members(a, "CustomViewResourceType")).toEqual(["ARCHIVE", "TASK"]);
    expect(members(a, "UserCustomViewResourceType")).toEqual(["TASK"]);
    expect(members(a, "WorkspaceCustomViewResourceType")).toEqual(["ARCHIVE"]);
    expect(members(b, "UserCustomViewResourceType")).toEqual(["ARCHIVE"]);
    expect(b.getType("WorkspaceCustomViewResourceType")).toBeUndefined();
    expect(() =>
      second.get(CustomViewRegistryService).require("workspace", "ARCHIVE"),
    ).toThrow("Unknown custom view resource");
  } finally {
    await first.close();
    await second.close();
  }
});
