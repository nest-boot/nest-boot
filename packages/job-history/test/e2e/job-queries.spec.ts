import { MikroORM } from "@mikro-orm/postgresql";
import { AuthGuard, AuthModule, User } from "@nest-boot/auth";
import { DatabaseModule } from "@nest-boot/database";
import { GraphQLModule } from "@nest-boot/graphql";
import {
  BaseJob,
  BaseQueue,
  Job,
  type JobExecution,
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
import { MockAuthModule, mockAuthService } from "../auth.fixture.js";
import { createRedisFixture } from "../redis.fixture.js";

describe.each(["uuid", "bigint"] as const)(
  "Job queries with %s IDs",
  (type) => {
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

    @Job(ReportsQueue, "report")
    class ReportJob extends BaseJob {
      readonly dataSchema = z.object({
        userId: z.string(),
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
      async process(job: JobExecution<typeof ReportJob>) {
        await job.updateProgress(
          job.data.detailedProgress ? { secret: "internal-progress" } : 80,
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
      let id = 9007199254740992n;
      const module = await Test.createTestingModule({
        imports: [
          JobHistoryModule.forRoot({
            primaryKey:
              type === "bigint"
                ? { type, generate: () => String(++id) }
                : undefined,
          }),
          ReportModule,
          ExportModule,
          DatabaseModule.forRoot(fixture.databaseOptions),
          GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false }),
        ],
      })
        .overrideModule(AuthModule)
        .useModule(MockAuthModule)
        .useMocker(mockAuthService)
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
        .addBulk([
          { data: { userId: "alice" } },
          { data: { userId: "alice", detailedProgress: true } },
        ]);
      const exportJob = await app.get(ExportsJob).add({ userId: "alice" });
      const privateJob = await app
        .get(PrivateReportJob)
        .add({ userId: "alice" });
      const hiddenJob = await app
        .get(HiddenReportsJob)
        .add({ userId: "alice" });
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
      userJob(id:"${hiddenId}"){id}
      privateReport: userJob(id:"${privateId}"){id}
      crossedPair: userJobs(first:1,filter:{queue:"reports", name:"export-report"}){edges{node{id}} pageInfo{hasNextPage}}
      userJobs(first:10,filter:{queue:"hidden-reports"}){edges{node{id}}}
    }`);
      expect(result.errors).toBeUndefined();
      expect(result.data).toEqual({
        userJob: null,
        privateReport: null,
        crossedPair: { edges: [], pageInfo: { hasNextPage: false } },
        userJobs: { edges: [] },
      });
    });
    it("reads synchronized history across queues and returns null for missing identifiers", async () => {
      if (type === "bigint") {
        expect(reportIds[0]).toMatch(/^\d{16,}$/);
      }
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
        [type === "bigint" ? "-1" : crypto.randomUUID(), null],
      ] as const) {
        const result = await graphql(
          "query($id: ID!) { userJob(id: $id) { id queue name status progress } }",
          { id },
        );
        expect(result.errors).toBeUndefined();
        expect(result.data.userJob).toEqual(expected);
      }
    });
    it("propagates a database error when the ID cannot be stored in the column", async () => {
      const result = await graphql('{ userJob(id: "invalid") { id } }');
      expect(result.errors).toMatchObject([{ path: ["userJob"] }]);
    });
    it("paginates history across queues using stable ID cursors", async () => {
      const query =
        "query($after: String) { userJobs(first: 1, after: $after) { pageInfo { endCursor hasNextPage } edges { node { id } } } }";
      const first = await graphql(query);
      expect(first.errors).toBeUndefined();
      expect(first.data.userJobs.pageInfo.hasNextPage).toBe(true);
      const second = await graphql(query, {
        after: first.data.userJobs.pageInfo.endCursor,
      });
      expect(second.errors).toBeUndefined();
      expect(second.data.userJobs.pageInfo.hasNextPage).toBe(true);
      const third = await graphql(query, {
        after: second.data.userJobs.pageInfo.endCursor,
      });
      expect(third.errors).toBeUndefined();
      expect(third.data.userJobs.pageInfo.hasNextPage).toBe(false);
      expect(
        new Set([
          first.data.userJobs.edges[0].node.id,
          second.data.userJobs.edges[0].node.id,
          third.data.userJobs.edges[0].node.id,
        ]),
      ).toEqual(new Set([...reportIds, exportId]));
    });
  },
);
