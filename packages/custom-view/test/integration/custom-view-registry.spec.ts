import { mixinUser } from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";
import {
  DynamicEnumModule,
  DynamicEnumRegistry,
  ObjectType,
} from "@nest-boot/graphql";
import { ConnectionBuilder } from "@nest-boot/graphql-connection";
import { DiscoveryModule } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { GraphQLSchema, isEnumType } from "graphql";

import { CUSTOM_VIEW_FEATURE_RESOURCES } from "../../src/custom-view.constants.js";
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

const compile = (...resources: (typeof task)[]) =>
  Test.createTestingModule({
    imports: [DiscoveryModule, DynamicEnumModule],
    providers: [
      CustomViewRegistryService,
      { provide: CUSTOM_VIEW_FEATURE_RESOURCES, useValue: resources },
    ],
  }).compile();

it("rejects distinct connections with the same resource key", async () => {
  await expect(
    compile(task, describeViewResource(OtherTaskConnection)),
  ).rejects.toThrow("Duplicate custom view resource: TASK");
});

it("isolates user and workspace resource enums across applications", async () => {
  const first = await compile(task, { ...archive, scope: "workspace" });
  const second = await compile(archive);
  try {
    const members = (
      app: typeof first,
      type: typeof CustomViewResourceType,
    ) => {
      const schema = app
        .get(DynamicEnumRegistry)
        .transform(new GraphQLSchema({ types: [type] }));
      const resource = schema.getType(type.name);
      assert(isEnumType(resource));
      return resource.getValues().map(({ name }) => name);
    };
    expect(members(first, CustomViewResourceType)).toEqual(["ARCHIVE", "TASK"]);
    expect(members(first, UserCustomViewResourceType)).toEqual(["TASK"]);
    expect(members(first, WorkspaceCustomViewResourceType)).toEqual([
      "ARCHIVE",
    ]);
    expect(members(second, UserCustomViewResourceType)).toEqual(["ARCHIVE"]);
    expect(() =>
      second.get(CustomViewRegistryService).require("workspace", "ARCHIVE"),
    ).toThrow("Unknown custom view resource");
  } finally {
    await first.close();
    await second.close();
  }
});
