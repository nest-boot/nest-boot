import { MikroORM } from "@mikro-orm/core";
import { AuthGuard, AuthModule, User } from "@nest-boot/auth";
import {
  jobAuthorizationHeaders,
  JobAuthService,
  RunAsSubmitter,
} from "@nest-boot/auth/queue";
import { DatabaseModule } from "@nest-boot/database";
import { GraphQLModule } from "@nest-boot/graphql";
import {
  BaseJob,
  BaseQueue,
  Job,
  type JobContext,
  Processor,
  Queue,
  QueueManager,
  QueueModule,
} from "@nest-boot/queue";
import { RequestContext } from "@nest-boot/request-context";
import { type INestApplication, Module } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { z } from "zod";

import { JobEntity, JobHistoryModule, JobStatus } from "../../src/index.js";
import { JobQueue } from "../../src/queues/job.queue.js";
import { MockAuthModule } from "../auth.fixture.js";
import { JobParentModule } from "../job-parent.fixture.js";
import { createRedisFixture } from "../redis.fixture.js";

describe("Job queries", () => {
  let fixture: Awaited<ReturnType<typeof createRedisFixture>>;
  let app: INestApplication;
  let reportIds: string[];
  let exportId: string;
  let hiddenId: string;
  let privateId: string;

  @Queue("reports")
  class ReportsQueue extends BaseQueue {
    constructor() {
      super(fixture.options);
    }
  }

  const submitter = {
    provide: JobAuthService,
    useValue: {
      select: jobAuthorizationHeaders,
      capture: () => ({ "auth-user-id": "alice" }),
      restore: vi.fn(),
    },
  };

  @Job(ReportsQueue, "report")
  @RunAsSubmitter()
  class ReportJob extends BaseJob {
    readonly payloadSchema = z.object({
      detailedProgress: z.boolean().optional(),
    });
    readonly resultSchema = z.object({ saved: z.boolean() });
  }
  @Queue("exports")
  class ExportsQueue extends ReportsQueue {}
  @Queue("hidden-reports")
  class HiddenReportsQueue extends ReportsQueue {}
  @Processor(ReportJob)
  class ReportProcessor {
    async process(job: JobContext<typeof ReportJob>) {
      await job.updateProgress(
        job.payload.detailedProgress ? { secret: "internal-progress" } : 80,
      );
      return { saved: true };
    }
  }
  @Job(ExportsQueue, "export-report")
  class ExportsJob extends ReportJob {}
  @Processor(ExportsJob)
  class ExportsProcessor extends ReportProcessor {}
  @Job(HiddenReportsQueue, "report")
  class HiddenReportsJob extends ReportJob {}
  @Processor(HiddenReportsJob)
  class HiddenReportsProcessor extends ReportProcessor {}

  @Job(ReportsQueue, "export-report")
  class PrivateReportJob extends ReportJob {}
  @Processor(PrivateReportJob)
  class PrivateReportProcessor extends ReportProcessor {}

  @Module({
    imports: [QueueModule, JobHistoryModule.forFeature([ReportJob])],
    providers: [
      submitter,
      ReportsQueue,
      ReportJob,
      ReportProcessor,
      PrivateReportJob,
      PrivateReportProcessor,
    ],
  })
  class ReportModule {}

  @Module({
    imports: [QueueModule, JobHistoryModule.forFeature([ExportsJob])],
    providers: [
      submitter,
      ExportsQueue,
      ExportsJob,
      ExportsProcessor,
      HiddenReportsQueue,
      HiddenReportsJob,
      HiddenReportsProcessor,
    ],
  })
  class ExportModule {}

  beforeAll(async () => {
    fixture = await createRedisFixture(false);
    const module = await Test.createTestingModule({
      imports: [
        JobHistoryModule.forRoot(),
        ReportModule,
        ExportModule,
        DatabaseModule.forRoot(fixture.databaseOptions),
        JobParentModule,
        GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false }),
      ],
    })
      .overrideModule(AuthModule)
      .useModule(MockAuthModule)
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .overrideProvider(JobQueue)
      .useFactory({ factory: () => new JobQueue(fixture.options) })
      .compile();
    await module.get(MikroORM).schema.create();
    app = module.createNestApplication();
    app.useLogger(false);
    app.use((_req: unknown, _res: unknown, next: () => void) => {
      const context = new RequestContext({
        type: "http",
        moduleRef: app.get(ModuleRef),
      });
      context.set(User, Object.assign(new User(), { id: "alice" }));
      void RequestContext.run(() => {
        next();
      }, context);
    });
    await app.listen(0, "127.0.0.1");
    await app.get(QueueManager).start();
    const jobs = await app
      .get(ReportJob)
      .addBulk([{ payload: {} }, { payload: { detailedProgress: true } }]);
    const exportJob = await app.get(ExportsJob).add({});
    const privateJob = await app.get(PrivateReportJob).add({});
    const hiddenJob = await app.get(HiddenReportsJob).add({});
    const em = app.get(MikroORM).em;
    await vi.waitFor(async () => {
      const rows = await em
        .fork()
        .find(JobEntity, { status: JobStatus.COMPLETED });
      expect(rows).toHaveLength(5);
      const privateRow = rows.find(
        (row) => row.queue === "reports" && row.jobId === privateJob.id,
      );
      if (!privateRow) {
        throw new Error("Missing private report history");
      }
      privateId = privateRow.id;
      reportIds = jobs.map((job) => {
        const row = rows.find(
          (row) => row.queue === "reports" && row.jobId === job.id,
        );
        if (!row) {
          throw new Error("Missing report history");
        }
        return row.id;
      });
      const row = rows.find(
        (row) => row.queue === "exports" && row.jobId === exportJob.id,
      );
      if (!row) {
        throw new Error("Missing export history");
      }
      exportId = row.id;
      const hidden = rows.find(
        (row) => row.queue === "hidden-reports" && row.jobId === hiddenJob.id,
      );
      if (!hidden) {
        throw new Error("Missing hidden report history");
      }
      hiddenId = hidden.id;
    });
  });
  afterAll(async () => {
    await app?.close();
    await fixture?.close();
  });

  /**
   * Executes a query through the application's real GraphQL endpoint.
   * @param query - GraphQL document.
   * @param variables - GraphQL variables.
   * @returns JSON response.
   */
  async function graphql(
    query: string,
    variables: Record<string, unknown> = {},
  ) {
    const response = await fetch(`${await app.getUrl()}/graphql`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query, variables }),
    });
    expect(response.status).toBe(200);
    return await response.json();
  }
  it("persists unregistered pairs and excludes them from scoped lookups and filtered pages", async () => {
    const result = await graphql(`{
      job(id:"${hiddenId}"){id}
      privateReport: job(id:"${privateId}"){id}
      user { crossedPair: jobs(first:1,filter:{queue:"reports", name:"export-report"}){edges{node{id}} pageInfo{hasNextPage}}
      jobs(first:10,filter:{queue:"hidden-reports"}){edges{node{id}}} }
    }`);
    expect(result.errors).toBeUndefined();
    expect(result.data).toEqual({
      job: null,
      privateReport: null,
      user: {
        crossedPair: { edges: [], pageInfo: { hasNextPage: false } },
        jobs: { edges: [] },
      },
    });
  });
  it("reads synchronized history across queues and returns null for missing identifiers", async () => {
    expect(reportIds[0]).toMatch(/^[0-9a-f-]{14}7/);
    for (const [id, expected] of [
      [
        reportIds[0],
        {
          id: reportIds[0],
          queue: "reports",
          name: "report",
          status: "COMPLETED",
          progress: 80,
        },
      ],
      [
        reportIds[1],
        {
          id: reportIds[1],
          queue: "reports",
          name: "report",
          status: "COMPLETED",
          progress: null,
        },
      ],
      [
        exportId,
        {
          id: exportId,
          queue: "exports",
          name: "export-report",
          status: "COMPLETED",
          progress: 80,
        },
      ],
      [crypto.randomUUID(), null],
    ] as const) {
      const result = await graphql(
        "query($id: ID!) { job(id: $id) { id queue name status progress } }",
        { id },
      );
      expect(result.errors).toBeUndefined();
      expect(result.data.job).toEqual(expected);
    }
  });
  it("propagates a database error when the ID cannot be stored in the column", async () => {
    const result = await graphql('{ job(id: "invalid") { id } }');
    expect(result.errors).toMatchObject([{ path: ["job"] }]);
  });
  it("paginates history across queues using stable ID cursors", async () => {
    const query =
      "query($after: String) { user { jobs(first: 1, after: $after) { pageInfo { endCursor hasNextPage } edges { node { id } } } } }";
    const first = await graphql(query);
    expect(first.errors).toBeUndefined();
    expect(first.data.user.jobs.pageInfo.hasNextPage).toBe(true);
    const second = await graphql(query, {
      after: first.data.user.jobs.pageInfo.endCursor,
    });
    expect(second.errors).toBeUndefined();
    expect(second.data.user.jobs.pageInfo.hasNextPage).toBe(true);
    const third = await graphql(query, {
      after: second.data.user.jobs.pageInfo.endCursor,
    });
    expect(third.errors).toBeUndefined();
    expect(third.data.user.jobs.pageInfo.hasNextPage).toBe(false);
    expect(
      new Set([
        first.data.user.jobs.edges[0].node.id,
        second.data.user.jobs.edges[0].node.id,
        third.data.user.jobs.edges[0].node.id,
      ]),
    ).toEqual(new Set([...reportIds, exportId]));
  });
});
