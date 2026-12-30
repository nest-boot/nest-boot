import { EntityManager, MikroORM as CoreMikroORM } from "@mikro-orm/core";
import type { MikroORM as SqlMikroORM } from "@mikro-orm/sql";
import {
  ApiKey,
  AuthAbility,
  type AuthModuleOptions,
  SELECTED_WORKSPACE,
  Session,
  User,
  UserApiKey,
  Workspace,
  WorkspaceMember,
  WorkspaceMemberStatus,
} from "@nest-boot/auth";
import { DatabaseModule } from "@nest-boot/database";
import { GraphQLModule } from "@nest-boot/graphql";
import {
  CountPrecision,
  GraphQLConnectionModule,
  OrderDirection,
} from "@nest-boot/graphql-connection";
import { QueueManager } from "@nest-boot/queue";
import { RequestContext } from "@nest-boot/request-context";
import type { INestApplication } from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";
import type { NextFunction, Request, Response } from "express";
import request from "supertest";

import {
  JobEntity,
  JobResolver,
  JobService,
  JobStatus,
} from "../../src/index.js";
import { CleanupJob } from "../../src/jobs/cleanup.job.js";
import { SyncJob } from "../../src/jobs/sync.job.js";
import { JobRepository } from "../../src/repositories/job.repository.js";
import { UserJobResolver } from "../../src/resolvers/user-job.resolver.js";
import { WorkspaceJobResolver } from "../../src/resolvers/workspace-job.resolver.js";
import { JobVisibilityService } from "../../src/services/job-visibility.service.js";
import { MockAuthModule } from "../auth.fixture.js";
import { JobParentModule } from "../job-parent.fixture.js";
import { createPostgresFixture } from "../postgres.fixture.js";

const id = (value: number) =>
  `00000000-0000-4000-8000-${String(value).padStart(12, "0")}`;
const nodeIds = (edges: { node: { id: string } }[]) =>
  edges.map(({ node }) => node.id);
const fieldNames = (fields: { name: string }[]) =>
  fields.map(({ name }) => name);

const authOptions: AuthModuleOptions = {
  features: {
    workspace: { enabled: true },
    user: { adminRoles: ["operator"], roles: { operator: [] } },
  },
};

describe("scoped Job GraphQL API", () => {
  let app: INestApplication | undefined;
  let moduleRef: TestingModule | undefined;
  let orm: SqlMikroORM;
  let database: Awaited<ReturnType<typeof createPostgresFixture>> | undefined;
  let jobs: JobService;
  const visibility = {
    pairs: ["reports", "exports", "schedule", "maintenance"].map((queue) => ({
      queue,
      name: "generate-report",
    })),
  };

  beforeAll(async () => {
    database = await createPostgresFixture("public");
    try {
      moduleRef = await Test.createTestingModule({
        imports: [
          DatabaseModule.forRoot({
            ...database.databaseOptions,
            entities: [JobEntity],
            healthCheck: false,
          }),
          MockAuthModule.forRoot(authOptions),
          GraphQLConnectionModule,
          GraphQLModule.forFeature({
            enums: [JobStatus, CountPrecision, OrderDirection],
          }),
          JobParentModule,
          GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false }),
        ],
        providers: [
          JobRepository,
          JobService,
          JobResolver,
          UserJobResolver,
          WorkspaceJobResolver,
          {
            provide: SyncJob,
            useValue: {
              queue: { name: "job", on: vi.fn() },
              add: vi.fn().mockResolvedValue(undefined),
            },
          },
          {
            provide: CleanupJob,
            useValue: {
              schedule: vi.fn().mockResolvedValue(undefined),
            },
          },
          {
            provide: QueueManager,
            useValue: {
              getQueues: () => [],
              stop: vi.fn().mockResolvedValue(undefined),
            },
          },
          { provide: JobVisibilityService, useValue: visibility },
        ],
      }).compile();
      orm = moduleRef.get(CoreMikroORM);
      await orm.schema.create();
      const fixtures = [
        {
          auth: { "auth-user-id": "101", "auth-workspace-id": "202" },
          day: 1,
          queue: "reports",
        },
        {
          auth: { "auth-user-id": "102", "auth-workspace-id": "201" },
          day: 2,
          queue: "exports",
        },
        {
          auth: { "auth-user-id": "101", "auth-workspace-id": "201" },
          day: 2,
          queue: "reports",
        },
        {
          auth: { "auth-user-id": "102", "auth-workspace-id": "202" },
          day: 4,
          queue: "reports",
        },
        {
          auth: { "auth-user-id": "101", "auth-workspace-id": "201" },
          day: 5,
          queue: "schedule",
        },
        { auth: { "auth-user-id": "101" }, day: 2, queue: "reports" },
        { auth: { "auth-workspace-id": "201" }, day: 6, queue: "reports" },
        { auth: {}, day: 8, queue: "maintenance" },
        {
          auth: { "auth-user-id": null, "auth-workspace-id": null },
          day: 8,
          queue: "maintenance",
        },
        {
          auth: { "auth-user-id": "", "auth-workspace-id": "" },
          day: 10,
          queue: "maintenance",
        },
        {
          auth: { "auth-user-id": "101", "auth-workspace-id": "201" },
          day: 11,
          queue: "hidden",
        },
        { auth: {}, day: 12, queue: "hidden" },
        {
          auth: { "auth-user-id": "101", "auth-workspace-id": "201" },
          day: 13,
          queue: "unregistered",
        },
        {
          auth: { "auth-user-id": "101", "auth-workspace-id": "201" },
          day: 14,
          queue: "reports",
          name: "private-job",
        },
        { auth: {}, day: 15, queue: "maintenance", name: "private-job" },
      ];
      for (const [index, fixture] of fixtures.entries()) {
        await orm.em.execute(
          "insert into job (id, queue, job_id, name, status, headers, progress, return_value, failed_reason, created_at) values (?, ?, ?, ?, ?, ?::jsonb, ?::jsonb, ?::jsonb, ?, ?)",
          [
            id(index + 1),
            fixture.queue,
            String(index + 1),
            fixture.name ?? "generate-report",
            JobStatus.COMPLETED,
            JSON.stringify({
              language: "en",
              timezone: "UTC",
              ...fixture.auth,
            }),
            JSON.stringify(index === 0 ? { secret: "progress" } : 20),
            JSON.stringify({ secret: "result" }),
            "private error",
            new Date(Date.UTC(2026, 0, fixture.day)),
          ],
        );
      }
      jobs = moduleRef.get(JobService);
      app = moduleRef.createNestApplication();
      app.useLogger(false);
      app.use((req: Request, _res: Response, next: NextFunction) => {
        const context = new RequestContext({ type: "http" });
        context.set(EntityManager, orm.em.fork());
        let ability = new AuthAbility([]);
        if (req.header("x-test-authenticated") === "true") {
          const userId = req.header("x-test-user") ?? "101";
          const workspaceId = req.header("x-test-workspace") ?? "201";
          const user = Object.assign(new User(), {
            id: userId,
            roles: [req.header("x-test-role") ?? "user"],
          });
          if (userId) {
            context.set(User, user);
          }
          if (workspaceId) {
            const workspace = Object.assign(new Workspace(), {
              id: workspaceId,
            });
            context.set(SELECTED_WORKSPACE, workspace);
            if (req.header("x-test-member") !== "false") {
              const status =
                req.header("x-test-member-status") === "DISABLED"
                  ? WorkspaceMemberStatus.DISABLED
                  : WorkspaceMemberStatus.ACTIVE;
              context.set(
                WorkspaceMember,
                Object.assign(new WorkspaceMember(), {
                  id: "301",
                  user,
                  workspace,
                  status,
                }),
              );
              if (status === WorkspaceMemberStatus.ACTIVE) {
                context.set(Workspace, workspace);
                ability = new AuthAbility([
                  { action: "read", subject: Workspace },
                ]);
              }
            }
          }
          if (req.header("x-test-api-key") === "true") {
            context.set(
              ApiKey,
              Object.assign(new UserApiKey(), {
                id: "401",
                user,
                permissions: [],
              }),
            );
          } else {
            context.set(Session, new Session());
          }
        }
        context.set(AuthAbility, ability);
        void RequestContext.run(() => {
          next();
        }, context);
      });
      await app.listen(0, "127.0.0.1");
    } catch (error) {
      try {
        await (app ?? moduleRef)?.close();
      } finally {
        app = undefined;
        moduleRef = undefined;
        await database.close();
        database = undefined;
      }
      throw error;
    }
  });

  afterAll(async () => {
    try {
      await (app ?? moduleRef)?.close();
    } finally {
      await database?.close();
    }
  });

  /**
   * Executes an HTTP query through the real AuthGuard and request EntityManager.
   * @param source - GraphQL query.
   * @param variables - GraphQL variables.
   * @param authenticated - Whether the request has an authenticated identity.
   * @returns Pending HTTP request, optionally extended with identity headers.
   */
  function query(
    source: string,
    variables: Record<string, unknown> = {},
    authenticated = true,
  ) {
    assert(app);
    return request(app.getHttpServer())
      .post("/graphql")
      .set("x-test-authenticated", String(authenticated))
      .send({ query: source, variables });
  }

  it.each([
    { role: "user", workspace: "", visible: [1, 3, 5, 6] },
    { role: "user", workspace: "201", visible: [1, 2, 3, 5, 6, 7] },
    { role: "operator", workspace: "", visible: [1, 3, 5, 6, 8, 9] },
    { role: "operator", workspace: "201", visible: [1, 2, 3, 5, 6, 7, 8, 9] },
  ])(
    "returns the union of visible jobs for $role with workspace '$workspace'",
    async ({ role, workspace, visible }) => {
      for (const value of [
        ...Array.from({ length: 15 }, (_, i) => i + 1),
        999,
      ]) {
        const { body } = await query(
          "query($id: ID!) { job(id: $id) { id } }",
          { id: id(value) },
        )
          .set("x-test-role", role)
          .set("x-test-workspace", workspace);
        expect(body.errors).toBeUndefined();
        expect(body.data.job).toEqual(
          visible.includes(value) ? { id: id(value) } : null,
        );
      }
    },
  );

  it.each(["user", "workspace", "system"])(
    "excludes hidden job identities from %s nodes and pagination even with explicit filters",
    async (field) => {
      const connection =
        "jobs(first:10,filter:$filter){edges{node{id}} pageInfo{hasNextPage hasPreviousPage}}";
      const selection =
        field === "system" ? connection : `${field} { ${connection} }`;
      const { body } = await query(`query($filter:JobFilter){ ${selection} }`, {
        filter: {
          $or: [
            { queue: "hidden" },
            { queue: "unregistered" },
            { name: "private-job" },
          ],
        },
      }).set("x-test-role", "operator");
      expect(body.errors).toBeUndefined();
      expect((field === "system" ? body.data : body.data[field]).jobs).toEqual({
        edges: [],
        pageInfo: { hasNextPage: false, hasPreviousPage: false },
      });
    },
  );

  it("returns empty scoped results when no job types are registered", async () => {
    const pairs = visibility.pairs;
    visibility.pairs = [];
    try {
      const { body } = await query(`{
        job(id:"${id(1)}"){id}
        user { jobs(first:10){edges{node{id}}} }
        workspace { jobs(first:10){edges{node{id}}} }
        jobs(first:10){edges{node{id}}}
      }`).set("x-test-role", "operator");
      expect(body.errors).toBeUndefined();
      expect(body.data.job).toBeNull();
      for (const parent of [body.data, body.data.user, body.data.workspace]) {
        expect(parent.jobs).toEqual({ edges: [] });
      }
    } finally {
      visibility.pairs = pairs;
    }
  });

  it.each(["job", "jobs"])("requires authentication for %s", async (field) => {
    const args = field === "jobs" ? "first: 10" : `id: "${id(8)}"`;
    const selection = field === "jobs" ? "edges { node { id } }" : "id";
    const { body } = await query(
      `{ ${field}(${args}) { ${selection} } }`,
      {},
      false,
    );
    expect(body.errors[0].extensions.code).toBe("UNAUTHORIZED");
  });

  it.each(["user", "admin"])(
    "denies system queries to a role not configured as administrator: %s",
    async (role) => {
      const { body } = await query(
        "{jobs(first: 10) { edges { node { id } } }}",
      ).set("x-test-role", role);
      expect(body.errors[0].extensions.code).toBe("FORBIDDEN");
    },
  );

  it("does not give an API key its owner's administrator access", async () => {
    const lookup = await query(`{job(id: "${id(8)}") {id}}`)
      .set("x-test-role", "operator")
      .set("x-test-api-key", "true");
    expect(lookup.body).toEqual({ data: { job: null } });
    const { body } = await query("{jobs(first: 10) { edges { node { id } } }}")
      .set("x-test-role", "operator")
      .set("x-test-api-key", "true");
    expect(body.errors[0].extensions.code).toBe("FORBIDDEN");
  });

  it.each([
    { header: "x-test-workspace", value: "" },
    { header: "x-test-member", value: "false" },
    { header: "x-test-member-status", value: WorkspaceMemberStatus.DISABLED },
  ])(
    "denies workspace reads for invalid membership: $header=$value",
    async ({ header, value }) => {
      const lookup = await query(`{ job(id: "${id(7)}") {id} }`).set(
        header,
        value,
      );
      if (value === "") {
        expect(lookup.body).toEqual({ data: { job: null } });
      } else {
        expect(lookup.body.errors[0].extensions.code).toBe("FORBIDDEN");
      }
      const { body } = await query(
        "{workspace { jobs(first: 10) { edges { node { id } } } }}",
      ).set(header, value);
      expect(body.errors[0].extensions.code).toBe("FORBIDDEN");
    },
  );

  it("denies user reads without a user identity", async () => {
    const { body } = await query(
      "{user { jobs(first: 10) { edges { node { id } } } }}",
    )
      .set("x-test-user", "")
      .set("x-test-workspace", "");
    expect(body.errors[0].extensions.code).toBe("FORBIDDEN");
  });

  it.each([
    ["user", "102"],
    ["workspace", "202"],
  ])(
    "rejects another %s's jobs even when its parent is readable",
    async (field, other) => {
      const { body } = await query(
        `{ ${field}(id:"${other}") { jobs(first: 1) { edges {node{id}} } } }`,
      ).set("x-test-role", "operator");
      expect(body.errors[0]).toMatchObject({
        path: [field, "jobs"],
        extensions: { code: "FORBIDDEN" },
      });
    },
  );

  it("keeps all three scopes isolated within one concurrent GraphQL operation", async () => {
    const { body } = await query(`{
      user { jobs(first: 20) {edges {node {id}}} }
      workspace { jobs(first: 20) {edges {node {id}}} }
      jobs(first: 20) {edges {node {id}}}
    }`).set("x-test-role", "operator");
    expect(body.errors).toBeUndefined();
    expect(body.data.user.jobs.edges.length).toBe(4);
    expect(body.data.workspace.jobs.edges.length).toBe(4);
    expect(body.data.jobs.edges.length).toBe(2);
    expect(nodeIds(body.data.user.jobs.edges)).toEqual([5, 6, 3, 1].map(id));
    expect(nodeIds(body.data.workspace.jobs.edges)).toEqual(
      [7, 5, 3, 2].map(id),
    );
    expect(nodeIds(body.data.jobs.edges)).toEqual([9, 8].map(id));
  });

  it("rejects direct scoped service calls without authentication context", async () => {
    for (const read of [
      () => jobs.getJob(id(1)),
      () => jobs.getUserJobConnection({ first: 10 }),
      () => jobs.getWorkspaceJobConnection({ first: 10 }),
      () => jobs.getSystemJobConnection({ first: 10 }),
    ]) {
      await expect(read()).rejects.toMatchObject({ status: 403 });
    }
  });

  it.each([
    { field: "user", direction: "ASC", ids: [1, 3, 6, 5] },
    { field: "user", direction: "DESC", ids: [5, 6, 3, 1] },
    { field: "workspace", direction: "ASC", ids: [2, 3, 5, 7] },
    { field: "workspace", direction: "DESC", ids: [7, 5, 3, 2] },
  ])(
    "paginates $field $direction with stable ties in both directions",
    async ({ field, direction, ids }) => {
      const source = `query($after: String, $before: String, $first: Int, $last: Int) {
      ${field} { jobs(first:$first, last:$last, after:$after, before:$before, orderBy:{field:CREATED_AT, direction:${direction}}) {
        edges {node{id}} pageInfo{startCursor endCursor hasNextPage}
      } }
    }`;
      const first = (await query(source, { first: 2 })).body;
      expect(first.errors).toBeUndefined();
      expect(first.data[field].jobs.pageInfo.hasNextPage).toBe(true);
      expect(nodeIds(first.data[field].jobs.edges)).toEqual(
        ids.slice(0, 2).map(id),
      );
      const second = (
        await query(source, {
          first: 2,
          after: first.data[field].jobs.pageInfo.endCursor,
        })
      ).body;
      expect(second.errors).toBeUndefined();
      expect(nodeIds(second.data[field].jobs.edges)).toEqual(
        ids.slice(2).map(id),
      );
      expect(second.data[field].jobs.pageInfo.hasNextPage).toBe(false);
      const previous = (
        await query(source, {
          last: 2,
          before: second.data[field].jobs.pageInfo.startCursor,
        })
      ).body;
      expect(previous.errors).toBeUndefined();
      expect(nodeIds(previous.data[field].jobs.edges)).toEqual(
        ids.slice(0, 2).map(id),
      );
    },
  );

  it.each([undefined, null])(
    "defaults missing or null ordering (%s) to newest-first compound cursors",
    async (orderBy) => {
      const source = `query($orderBy:JobOrder,$after:String){user { jobs(first:2,after:$after,orderBy:$orderBy){edges{node{id}} pageInfo{endCursor}} }}`;
      const first = (await query(source, { orderBy })).body;
      expect(first.errors).toBeUndefined();
      expect(nodeIds(first.data.user.jobs.edges)).toEqual([5, 6].map(id));
      const cursor = JSON.parse(
        Buffer.from(
          first.data.user.jobs.pageInfo.endCursor,
          "base64",
        ).toString(),
      );
      expect(cursor).toEqual({ id: id(6), value: "2026-01-02T00:00:00.000Z" });
      const second = (
        await query(source, {
          orderBy,
          after: first.data.user.jobs.pageInfo.endCursor,
        })
      ).body;
      expect(second.errors).toBeUndefined();
      expect(nodeIds(second.data.user.jobs.edges)).toEqual([3, 1].map(id));
    },
  );

  it("intersects the authorized records with client filters and search", async () => {
    const { body } = await query(
      `query($filter:JobFilter){user { jobs(first:20,filter:$filter,query:"name:generate-report"){edges{node{id}}} }}`,
      {
        filter: {
          $or: [{ queue: "reports" }, { queue: "exports" }],
          status: "completed",
          created_at: { $gte: "2026-01-01T00:00:00Z" },
        },
      },
    );
    expect(body.errors).toBeUndefined();
    expect(body.data.user.jobs.edges.length).toBe(3);
    expect(nodeIds(body.data.user.jobs.edges)).toEqual([6, 3, 1].map(id));
  });

  it("rejects identity filtering outside the declared fields", async () => {
    const { body } = await query(
      "query($filter:JobFilter){user { jobs(first:10,filter:$filter){ edges { node { id } } } }}",
      { filter: { headers: { "auth-user-id": "102" } } },
    );
    expect(body.errors).toBeDefined();
    expect(body.data).toBeUndefined();
  });

  it("isolates identities between parallel HTTP requests", async () => {
    const source = "{user { jobs(first:10){edges{node{id}}} }}";
    const [first, second] = await Promise.all([
      query(source),
      query(source).set("x-test-user", "102").set("x-test-workspace", ""),
    ]);
    expect(first.body.errors).toBeUndefined();
    expect(second.body.errors).toBeUndefined();
    expect(first.body.data.user.jobs.edges.length).toBe(4);
    expect(second.body.data.user.jobs.edges.length).toBe(2);
    expect(nodeIds(second.body.data.user.jobs.edges)).toEqual([4, 2].map(id));
  });

  it("keeps payloads, results, errors and internal identifiers private", async () => {
    const { body } = await query('{__type(name:"Job"){fields{name}}}');
    const fields = fieldNames(body.data.__type.fields);
    for (const field of [
      "payload",
      "headers",
      "returnValue",
      "failedReason",
      "jobId",
      "lastEventMs",
      "lastEventSeq",
    ]) {
      expect(fields).not.toContain(field);
    }
    const result = (await query(`{job(id:"${id(1)}"){progress}}`)).body;
    expect(result.data.job.progress).toBeNull();
  });
});
