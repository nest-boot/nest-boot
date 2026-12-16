import { mixinUser } from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";
import { ObjectType } from "@nest-boot/graphql";
import { ConnectionBuilder } from "@nest-boot/graphql-connection";
import { toZodSchema } from "@nest-boot/validator";
import { DiscoveryModule } from "@nestjs/core";
import { Test } from "@nestjs/testing";

import { CUSTOM_VIEW_FEATURE_RESOURCES } from "../../src/custom-view.constants.js";
import { CreateUserCustomViewInput } from "../../src/dtos/create-user-custom-view.input.js";
import { CreateWorkspaceCustomViewInput } from "../../src/dtos/create-workspace-custom-view.input.js";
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
    imports: [DiscoveryModule],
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

it("replaces all three enums and keeps cached input validation in sync", async () => {
  await (await compile(task, { ...archive, scope: "workspace" })).close();
  const user = toZodSchema(CreateUserCustomViewInput);
  const workspace = toZodSchema(CreateWorkspaceCustomViewInput);
  const input = { name: "Saved", resourceType: "ARCHIVE", definition: {} };
  expect(Object.keys(CustomViewResourceType)).toEqual(["ARCHIVE", "TASK"]);
  expect(user.safeParse(input).success).toBe(false);
  expect(workspace.safeParse(input).success).toBe(true);

  await (await compile(archive)).close();
  expect(Object.keys(CustomViewResourceType)).toEqual(["ARCHIVE"]);
  expect(Object.keys(UserCustomViewResourceType)).toEqual(["ARCHIVE"]);
  expect(Object.keys(WorkspaceCustomViewResourceType)).toEqual([]);
  expect(user.safeParse(input).success).toBe(true);
  expect(workspace.safeParse(input).success).toBe(false);

  await (await compile()).close();
  expect(Object.keys(CustomViewResourceType)).toEqual([]);
  expect(user.safeParse(input).success).toBe(false);
});
