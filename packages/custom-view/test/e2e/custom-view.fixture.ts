import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { PgliteDriver } from "@mikro-orm/pglite";
import {
  AuthModule,
  type AuthModuleOptions,
  mixinUser,
  mixinWorkspace,
} from "@nest-boot/auth";
import { BaseEntity, DatabaseModule } from "@nest-boot/database";
import {
  Args,
  ArgsType,
  Field,
  Float,
  GqlExecutionContext,
  GraphQLModule,
  Mutation,
  ObjectType,
  Query,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";
import {
  ConnectionBuilder,
  Count,
  GraphQLConnectionModule,
  OrderDirection,
} from "@nest-boot/graphql-connection";
import {
  type ExecutionContext,
  type INestApplication,
  type Provider,
  UseGuards,
} from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { Test } from "@nestjs/testing";

import { CustomViewModule } from "../../src/index.js";
import { ViewGuard } from "./view-guard.fixture.js";

@Entity()
@ObjectType({ description: "User note fixture." })
export class Note extends mixinUser(BaseEntity) {
  @Field(() => String)
  @Property({ type: t.text })
  title!: string;
}
@Entity()
@ObjectType({ description: "Workspace issue fixture." })
export class Issue extends mixinWorkspace(BaseEntity) {
  @Field(() => Float)
  @Property({ type: t.float })
  priority!: number;
}
const noteDefinition = new ConnectionBuilder(Note)
  .addField({
    field: "created_at",
    replacement: "createdAt",
    type: "datetime",
    filterable: true,
    sortable: true,
  })
  .addField({
    field: "title",
    type: "string",
    filterable: true,
    sortable: true,
  })
  .build();
@ObjectType({ description: "Note page." })
class NoteConnection extends noteDefinition.Connection {}
@ArgsType()
class NoteArgs extends noteDefinition.ConnectionArgs {}

@Resolver()
class NoteResolver {
  @Query(() => NoteConnection, { description: "Lists personal notes." })
  notes(@Args() args: NoteArgs) {
    return NoteConnection.find(args);
  }
}
const issueDefinition = new ConnectionBuilder(Issue)
  .addField({
    field: "issue_priority",
    replacement: "priority",
    type: "number",
    filterable: true,
    sortable: true,
  })
  .build();
@ObjectType({ description: "Issue page." })
class IssueConnection extends issueDefinition.Connection {}
@ArgsType()
class IssueArgs extends issueDefinition.ConnectionArgs {
  @Field(() => issueDefinition.Order, {
    nullable: true,
    defaultValue: { field: "priority", direction: OrderDirection.ASC },
  })
  declare orderBy: InstanceType<typeof issueDefinition.Order> | null;
}
@ArgsType()
class IssueCountArgs extends issueDefinition.CountArgs {}
@ArgsType()
class IssueBulkArgs extends issueDefinition.BulkArgs {}

export const inspectGuardArgs = vi.fn((context: ExecutionContext) =>
  GqlExecutionContext.create(context).getArgs<Record<string, unknown>>(),
);

@Resolver(() => Issue)
class IssueResolver {
  @Query(() => IssueConnection, { description: "List matching issues." })
  @UseGuards({
    canActivate(context: ExecutionContext) {
      inspectGuardArgs(context);
      return true;
    },
  })
  issues(@Args() args: IssueArgs) {
    return IssueConnection.find(args);
  }

  @Query(() => Count, { description: "Count matching issues." })
  matchingIssues(@Args() args: IssueCountArgs) {
    return IssueConnection.count(args);
  }

  @Mutation(() => Float, { description: "Preview the bulk selection." })
  async issueBulkPreview(@Args() args: IssueBulkArgs) {
    return (await IssueConnection.count(args)).count;
  }

  @Mutation(() => Count, { description: "Count without bulk arguments." })
  issueCountPreview(@Args() args: IssueCountArgs) {
    return IssueConnection.count(args);
  }

  @ResolveField(() => IssueConnection, { description: "Nested issue list." })
  children(@Args() args: IssueArgs) {
    return IssueConnection.find(args);
  }

  @ResolveField(() => Count, { description: "Nested issue count." })
  childrenCount(@Args() args: IssueCountArgs) {
    return IssueConnection.count(args);
  }
}

beforeAll(() => {
  vi.stubEnv("APP_SECRET", crypto.randomUUID() + crypto.randomUUID());
});
afterAll(() => {
  vi.unstubAllEnvs();
});
/**
 * @param workspaces - Enable workspace authentication and register the issue list.
 * @param onQuery - Optional observer for SQL issued by the integration database.
 * @param providers - Extra resolvers for the current suite.
 * @param primaryKey - Optional Auth key strategy.
 * @returns The compiled Nest test module.
 */
export async function compile(
  workspaces: boolean,
  onQuery?: (sql: string, params: readonly unknown[]) => string,
  providers: Provider[] = [],
  primaryKey?: AuthModuleOptions["primaryKey"],
) {
  return await Test.createTestingModule({
    imports: [
      GraphQLConnectionModule,
      GraphQLModule.forRoot({
        autoSchemaFile: true,
        graphiql: false,
      }),
      DatabaseModule.forRoot({
        driver: PgliteDriver,
        ...(onQuery && { onQuery }),
        dbName: "memory://",
        entities: workspaces ? [Note, Issue] : [Note],
      }),
      AuthModule.forRoot({
        features: { workspace: { enabled: workspaces } },
        primaryKey,
        baseURL: "http://localhost",
      }),
      // Both features contribute NoteConnection when workspace support is enabled.
      CustomViewModule.forFeature([NoteConnection]),
      ...(workspaces
        ? [CustomViewModule.forFeature([NoteConnection, IssueConnection])]
        : []),
    ],
    providers: [
      ...providers,
      ...(workspaces ? [NoteResolver, IssueResolver] : [NoteResolver]),
      { provide: APP_GUARD, useClass: ViewGuard },
    ],
  }).compile();
}

/**
 * Compiles and initializes a Nest application for custom view integration suites.
 * @param workspaces - Enable workspace authentication and register the issue list.
 * @param onQuery - Optional observer for SQL issued by the integration database.
 * @param providers - Extra resolvers for the current suite.
 * @param primaryKey - Optional Auth key strategy.
 * @returns Initialized Nest application.
 */
export async function createCustomViewApp(
  workspaces: boolean,
  onQuery?: (sql: string, params: readonly unknown[]) => string,
  providers: Provider[] = [],
  primaryKey?: AuthModuleOptions["primaryKey"],
): Promise<INestApplication> {
  const moduleRef = await compile(workspaces, onQuery, providers, primaryKey);
  let app: INestApplication | undefined;
  try {
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
    return app;
  } catch (error) {
    await (app ?? moduleRef).close();
    throw error;
  }
}
