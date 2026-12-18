import { MikroORM } from "@mikro-orm/core";
import { AuthModule, mixinUser, mixinWorkspace } from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";
import {
  GraphQLModule,
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
  ObjectType,
  Query,
  Resolver,
} from "@nest-boot/graphql";
import {
  ConnectionBuilder,
  type ConnectionClass,
} from "@nest-boot/graphql-connection";
import { Test } from "@nestjs/testing";
import * as fc from "fast-check";
import { type GraphQLSchema, isEnumType } from "graphql";
import { onTestFinished } from "vitest";

import { CustomViewModule } from "../../src/custom-view.module.js";
import {
  CustomViewResourceType,
  UserCustomViewResourceType,
  WorkspaceCustomViewResourceType,
} from "../../src/enums/custom-view-resource-type.enum.js";
import { CustomViewRegistryService } from "../../src/services/custom-view-registry.service.js";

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

class WorkspaceTask extends mixinWorkspace(BaseEntity) {}
const workspaceDefinition = new ConnectionBuilder(WorkspaceTask).build();

@ObjectType("ArchiveConnection", { description: "Archived workspace tasks." })
class WorkspaceArchiveConnection extends workspaceDefinition.Connection {}

@Resolver()
class ResourceResolver {
  @Query(() => CustomViewResourceType)
  resource() {
    return "TASK";
  }
}

const compile = (...connections: ConnectionClass<object>[]) =>
  Test.createTestingModule({
    imports: [
      ...connections.map((connection) =>
        CustomViewModule.forFeature([connection]),
      ),
      GraphQLSchemaBuilderModule,
      GraphQLModule.forFeature({
        types: connections.includes(WorkspaceArchiveConnection)
          ? [UserCustomViewResourceType, WorkspaceCustomViewResourceType]
          : [UserCustomViewResourceType],
      }),
    ],
  })
    .overrideModule(AuthModule)
    .useModule(class MockAuthModule {})
    .overrideProvider(MikroORM)
    .useValue({
      em: {
        fork: vi.fn().mockReturnThis(),
        getConnection: () => ({}),
        getRepository: vi.fn(),
      },
      close: vi.fn(),
    })
    .compile();

const members = (schema: GraphQLSchema, name: string) => {
  const type = schema.getType(name);
  if (!type) {
    return [];
  }
  assert(isEnumType(type));
  return type.getValues().map((member) => member.name);
};

it("rejects distinct connections with the same resource key", async () => {
  await expect(compile(TaskConnection, OtherTaskConnection)).rejects.toThrow(
    "Duplicate custom view resource: TASK",
  );
});

it.each(["mixed", "user"])(
  "isolates resource enums when building the %s schema first",
  async (order) => {
    const build = async (...connections: ConnectionClass<object>[]) => {
      const ref = await compile(...connections);
      onTestFinished(() => ref.close());
      const schema = await ref
        .get(GraphQLSchemaFactory)
        .create([ResourceResolver]);
      return { schema, registry: ref.get(CustomViewRegistryService) };
    };
    const mixed = () => build(TaskConnection, WorkspaceArchiveConnection);
    const user = () => build(ArchiveConnection);
    const first = order === "mixed" ? await mixed() : await user();
    const second = order === "mixed" ? await user() : await mixed();
    const [a, b] = order === "mixed" ? [first, second] : [second, first];
    expect(members(a.schema, "CustomViewResourceType")).toEqual([
      "ARCHIVE",
      "TASK",
    ]);
    expect(members(a.schema, "UserCustomViewResourceType")).toEqual(["TASK"]);
    expect(members(a.schema, "WorkspaceCustomViewResourceType")).toEqual([
      "ARCHIVE",
    ]);
    expect(members(b.schema, "UserCustomViewResourceType")).toEqual([
      "ARCHIVE",
    ]);
    expect(b.schema.getType("WorkspaceCustomViewResourceType")).toBeUndefined();
    expect(() => b.registry.require("workspace", "ARCHIVE")).toThrow(
      "Unknown custom view resource",
    );
    expect(members(b.schema, "CustomViewResourceType")).toEqual(["ARCHIVE"]);
    expect(() => a.registry.require("user", "ARCHIVE")).toThrow(
      "Unknown custom view resource",
    );
  },
);

it("deduplicates repeated resources without crossing scope boundaries", async () => {
  const registrations = fc.array(
    fc.constantFrom(
      TaskConnection,
      ArchiveConnection,
      WorkspaceArchiveConnection,
    ),
    { minLength: 1, maxLength: 7 },
  );
  await fc.assert(
    fc.property(registrations, async (connections) => {
      const personal = connections.includes(ArchiveConnection);
      const shared = connections.includes(WorkspaceArchiveConnection);
      if (personal && shared) {
        await expect(compile(...connections)).rejects.toThrow(
          "Duplicate custom view resource: ARCHIVE",
        );
        return;
      }
      const ref = await compile(...connections);
      try {
        const schema = await ref
          .get(GraphQLSchemaFactory)
          .create([ResourceResolver]);
        const user = personal ? ["ARCHIVE"] : [];
        if (connections.includes(TaskConnection)) {
          user.push("TASK");
        }
        const workspace = shared ? ["ARCHIVE"] : [];
        expect(members(schema, "CustomViewResourceType")).toEqual(
          [...user, ...workspace].sort(),
        );
        expect(members(schema, "UserCustomViewResourceType")).toEqual(user);
        expect(members(schema, "WorkspaceCustomViewResourceType")).toEqual(
          workspace,
        );
      } finally {
        await ref.close();
      }
    }),
    {
      numRuns: 20,
      examples: [
        [[TaskConnection, WorkspaceArchiveConnection, TaskConnection]],
        [[WorkspaceArchiveConnection, ArchiveConnection]],
      ],
    },
  );
});
