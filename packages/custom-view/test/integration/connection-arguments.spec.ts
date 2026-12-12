import {
  UserApiKeyConnection,
  UserApiKeyConnectionArgs,
  WorkspaceApiKeyConnection,
  WorkspaceApiKeyConnectionArgs,
} from "@nest-boot/auth";
import {
  Args,
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
  Query,
  Resolver,
} from "@nest-boot/graphql";
import {
  CONNECTION_DEFINITION_EXTENSION,
  ConnectionManager,
  Count,
  getConnectionMetadata,
} from "@nest-boot/graphql-connection";
import { Test } from "@nestjs/testing";

@Resolver()
class KeyCounts {
  constructor(private readonly cm: ConnectionManager) {}

  @Query(() => Count)
  personal(@Args() args: UserApiKeyConnectionArgs) {
    return this.cm.count(UserApiKeyConnection, args);
  }

  @Query(() => Count)
  workspace(@Args() args: WorkspaceApiKeyConnectionArgs) {
    return this.cm.count(WorkspaceApiKeyConnection, args);
  }
}

it("distinguishes hand-built connection arguments backed by the same API key entity", async () => {
  const app = await Test.createTestingModule({
    imports: [GraphQLSchemaBuilderModule],
  }).compile();
  try {
    const schema = await app.get(GraphQLSchemaFactory).create([KeyCounts]);
    const counts = schema.getQueryType()?.getFields();
    assert.isDefined(counts);
    const personal = getConnectionMetadata(UserApiKeyConnection);
    const workspace = getConnectionMetadata(WorkspaceApiKeyConnection);
    expect(personal.entityClass).toBe(workspace.entityClass);
    for (const [field, expected, other] of [
      [counts.personal, personal, workspace],
      [counts.workspace, workspace, personal],
    ] as const) {
      const matches = field.args.find((arg) => arg.name === "filter")
        ?.extensions[CONNECTION_DEFINITION_EXTENSION];
      if (typeof matches !== "function") {
        throw new Error(`Missing connection metadata on ${field.name}.filter`);
      }
      expect(matches(expected)).toBe(true);
      expect(matches(other)).toBe(false);
    }
  } finally {
    await app.close();
  }
});
