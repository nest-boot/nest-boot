import { AuthResourceScope } from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";
import { ObjectType } from "@nest-boot/graphql";
import { ConnectionBuilder } from "@nest-boot/graphql-connection";
import { DiscoveryModule } from "@nestjs/core";
import { Test } from "@nestjs/testing";

import { CUSTOM_VIEW_FEATURE_RESOURCES } from "../../src/custom-view.constants.js";
import { CustomViewRegistryService } from "../../src/services/custom-view-registry.service.js";
import { describeViewResource } from "../../src/utils/describe-view-resource.util.js";

class Task extends BaseEntity {}
const definition = new ConnectionBuilder(Task).build();

@AuthResourceScope("user")
@ObjectType({ description: "Personal tasks." })
class TaskConnection extends definition.Connection {}

@AuthResourceScope("user")
@ObjectType({ description: "Archived personal tasks." })
class ArchiveConnection extends definition.Connection {}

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

it("rejects duplicate registrations and requires stable resource enums across bootstraps", async () => {
  await expect(compile(task, task)).rejects.toThrow(
    "Duplicate custom view resource: TASK",
  );
  await (await compile(task)).close();
  const restarted = await compile(task);
  try {
    const registry = restarted.get(CustomViewRegistryService);
    expect([...registry.registeredResources()]).toEqual([task]);
  } finally {
    await restarted.close();
  }
  await expect(compile(archive)).rejects.toThrow(/resources have changed/);
  await expect(compile(task, archive)).rejects.toThrow(
    /resources have changed/,
  );
});
