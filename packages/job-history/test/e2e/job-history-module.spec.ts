import { MikroORM } from "@mikro-orm/core";
import { AuthGuard, AuthModule, WorkspaceService } from "@nest-boot/auth";
import {
  GraphQLForbiddenError,
  GraphQLModule,
  GraphQLSchemaHost,
} from "@nest-boot/graphql";
import { BaseJob } from "@nest-boot/queue";
import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  Module,
  SetMetadata,
  UseGuards,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import {
  isEnumType,
  isInputObjectType,
  isIntrospectionType,
  isObjectType,
  isScalarType,
  isSpecifiedScalarType,
} from "graphql";
import request from "supertest";
import { z } from "zod";

import { JobHistoryModule } from "../../src/job-history.module.js";
import { SyncProcessor } from "../../src/processors/sync.processor.js";
import { JobResolver } from "../../src/resolvers/job.resolver.js";
import { JobService } from "../../src/services/job.service.js";
import { mockAuthService } from "../auth.fixture.js";

@Module({})
class MockInfrastructureModule {}

const mockOrm = {
  em: {
    getConnection: () => ({}),
    getRepository: vi.fn(),
    fork: vi.fn().mockReturnThis(),
  },
  close: vi.fn(),
};

vi.mock("bullmq", async (original) => {
  const actual = await original<typeof import("bullmq")>();
  const { EventEmitter } = await import("node:events");
  return {
    ...actual,
    QueueEvents: class extends EventEmitter {
      close = vi.fn().mockResolvedValue(undefined);
      run = vi.fn().mockResolvedValue(undefined);
      waitUntilReady = vi.fn().mockResolvedValue(undefined);
    },
    Queue: class extends EventEmitter {
      close = vi.fn().mockResolvedValue(undefined);
      upsertJobScheduler = vi.fn().mockResolvedValue(undefined);
      constructor(
        readonly name: string,
        readonly opts: object,
      ) {
        super();
      }
    },
  };
});

it("shares job services across static and feature imports without mounting a resolver", async () => {
  @Module({ imports: [JobHistoryModule.forFeature([])] })
  class ReportsModule {
    constructor(readonly jobService: JobService) {}
  }

  const ref = await Test.createTestingModule({
    imports: [JobHistoryModule, ReportsModule],
  })
    .overrideProvider(MikroORM)
    .useValue(mockOrm)
    .overrideModule(AuthModule)
    .useModule(MockInfrastructureModule)
    .useMocker(mockAuthService)
    .compile();
  try {
    expect(ref.get(JobHistoryModule, { each: true })).toHaveLength(1);
    expect(ref.get(ReportsModule).jobService).toBe(ref.get(JobService));
    expect(() => ref.get(JobResolver)).toThrow();
  } finally {
    await ref.close();
  }
});

it("requires an existing job provider for each feature registration", async () => {
  class MissingJob extends BaseJob {
    readonly dataSchema = z.object({});
  }
  const ref = await Test.createTestingModule({
    imports: [JobHistoryModule.forFeature([MissingJob])],
  })
    .overrideProvider(MikroORM)
    .useValue(mockOrm)
    .overrideModule(AuthModule)
    .useModule(MockInfrastructureModule)
    .useMocker(mockAuthService)
    .compile();
  try {
    await expect(ref.init()).rejects.toThrow(/MissingJob/);
  } finally {
    await ref.close();
  }
});

it.each([true, false])(
  "registers the module with workspace enabled: %s",
  async (workspaceEnabled) => {
    const module = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false }),
        JobHistoryModule.forRoot(),
        JobHistoryModule,
      ],
      providers: workspaceEnabled
        ? []
        : [{ provide: WorkspaceService, useValue: null }],
    })
      .overrideProvider(MikroORM)
      .useValue(mockOrm)
      .overrideModule(AuthModule)
      .useModule(MockInfrastructureModule)
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .useMocker(mockAuthService)
      .compile();
    const app = module.createNestApplication();
    app.useLogger(false);
    try {
      await app.init();
      expect(module.get(JobService)).toBeInstanceOf(JobService);
      expect(module.get(JobResolver)).toBeInstanceOf(JobResolver);
      expect(module.get(SyncProcessor)).toBeInstanceOf(SyncProcessor);
      if (!workspaceEnabled) {
        expect(module.get(WorkspaceService)).toBeNull();
        const response = await request(app.getHttpServer())
          .post("/graphql")
          .send({
            query:
              '{ workspaceJob(id: "ignored") { id } workspaceJobs(first: 1) { edges { node { id } } } }',
          });
        expect(response.status).toBe(200);
        expect(response.body.errors).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              extensions: expect.objectContaining({ code: "FORBIDDEN" }),
            }),
          ]),
        );
        expect(
          response.body.errors.every(
            (error: { message: string }) =>
              error.message === "An authorized current workspace is required.",
          ),
        ).toBe(true);
      }
      const schema = module.get(GraphQLSchemaHost).schema;
      expect(Object.keys(schema.getQueryType()?.getFields() ?? {})).toEqual(
        expect.arrayContaining([
          "userJob",
          "userJobs",
          "workspaceJob",
          "workspaceJobs",
          "systemJob",
          "systemJobs",
        ]),
      );
      for (const forbiddenField of ["job", "jobs", "adminJob", "adminJobs"]) {
        expect(schema.getQueryType()?.getFields()).not.toHaveProperty(
          forbiddenField,
        );
      }
      expect(schema.getType("Job")).toBeDefined();
      const status = schema.getType("JobStatus");
      assert(isEnumType(status));
      expect(status.coerceOutputValue("waiting-children")).toBe(
        "WAITING_CHILDREN",
      );
      expect(status.coerceOutputValue("unknown")).toBe("UNKNOWN");
      const orderField = schema.getType("JobOrderField");
      expect(
        orderField && isEnumType(orderField)
          ? orderField.getValues().map(({ name }) => name)
          : [],
      ).toEqual(["CREATED_AT"]);
      for (const type of Object.values(schema.getTypeMap())) {
        if (isIntrospectionType(type) || isSpecifiedScalarType(type)) {
          continue;
        }
        if (type.name !== "Query" && type.name !== "Mutation") {
          expect(type.description, `Type ${type.name}`).toBeTruthy();
        }
        if (isObjectType(type)) {
          for (const field of Object.values(type.getFields())) {
            expect(
              field.description,
              `Field ${type.name}.${field.name}`,
            ).toBeTruthy();
            for (const arg of field.args) {
              expect(
                arg.description,
                `Arg ${type.name}.${field.name}(${arg.name})`,
              ).toBeTruthy();
            }
          }
        } else if (isInputObjectType(type)) {
          for (const field of Object.values(type.getFields())) {
            expect(
              field.description,
              `InputField ${type.name}.${field.name}`,
            ).toBeTruthy();
          }
        } else if (isEnumType(type)) {
          for (const value of type.getValues()) {
            expect(
              value.description,
              `EnumValue ${type.name}.${value.name}`,
            ).toBeTruthy();
          }
        } else if (isScalarType(type)) {
          expect(type.description, `Scalar ${type.name}`).toBeTruthy();
        }
      }
    } finally {
      await app.close();
    }
  },
);

it("supports forRoot and forRootAsync custom decorators and dynamic guard overrides", async () => {
  const EXTRA_TAG_KEY = "test:jobHistoryExtra";
  const ExtraTag = () => SetMetadata(EXTRA_TAG_KEY, "configured-queue-tag");
  let observedTag: string | undefined;

  const EXPECTED_TAG = Symbol("EXPECTED_TAG");
  @Module({
    providers: [{ provide: EXPECTED_TAG, useValue: "configured-queue-tag" }],
    exports: [EXPECTED_TAG],
  })
  class GuardConfigModule {}

  @Injectable()
  class ExtraTagGuard implements CanActivate {
    constructor(
      private readonly reflector: Reflector,
      @Inject(EXPECTED_TAG) private readonly expectedTag: string,
    ) {}

    canActivate(context: ExecutionContext): boolean {
      const tag = this.reflector.getAllAndOverride<string>(EXTRA_TAG_KEY, [
        context.getHandler(),
        context.getClass(),
      ]);
      observedTag = tag;
      if (tag === this.expectedTag) {
        return true;
      }
      throw new GraphQLForbiddenError("Missing extra tag");
    }
  }

  @Module({
    imports: [
      JobHistoryModule.forRootAsync({
        imports: [GuardConfigModule],
        decorators: [ExtraTag(), UseGuards(ExtraTagGuard)],
        useFactory: async () => {
          await new Promise<void>((resolve) => setImmediate(resolve));
          return {};
        },
      }),
    ],
    exports: [JobHistoryModule],
  })
  class ReExportedJobHistoryModule {}

  const decoratedModule = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({
        autoSchemaFile: true,
        graphiql: false,
      }),
      ReExportedJobHistoryModule,
    ],
  })
    .overrideProvider(MikroORM)
    .useValue(mockOrm)
    .overrideModule(AuthModule)
    .useModule(MockInfrastructureModule)
    .overrideGuard(AuthGuard)
    .useValue({ canActivate: () => true })
    .useMocker(mockAuthService)
    .compile();
  const decoratedApp = decoratedModule.createNestApplication();
  decoratedApp.useLogger(false);
  try {
    await decoratedApp.init();
    expect(
      decoratedModule.get(GraphQLSchemaHost).schema.getQueryType()?.getFields()
        .userJob,
    ).toBeDefined();
    const getUserJobSpy = vi
      .spyOn(decoratedModule.get(JobService), "getUserJob")
      .mockResolvedValueOnce(null);
    const jobRes = await request(decoratedApp.getHttpServer())
      .post("/graphql")
      .send({
        query: '{ userJob(id: "00000000-0000-0000-0000-000000000001") { id } }',
      });
    expect(jobRes.status).toBe(200);
    expect(jobRes.body).toEqual({ data: { userJob: null } });
    expect(observedTag).toBe("configured-queue-tag");
    expect(getUserJobSpy).toHaveBeenCalledWith(
      "00000000-0000-0000-0000-000000000001",
    );
  } finally {
    await decoratedApp.close();
  }

  @Injectable()
  class UnconstructedDynamicQueueGuard implements CanActivate {
    constructor() {
      throw new Error("UnconstructedDynamicQueueGuard should be overridden");
    }
    canActivate(): boolean {
      return false;
    }
  }

  let dynamicQueueGuardOverridden = false;
  const overriddenDynamicGuardModule = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false }),
      JobHistoryModule.forRoot({
        decorators: [UseGuards(UnconstructedDynamicQueueGuard)],
      }),
    ],
  })
    .overrideProvider(MikroORM)
    .useValue(mockOrm)
    .overrideModule(AuthModule)
    .useModule(MockInfrastructureModule)
    .overrideGuard(AuthGuard)
    .useValue({ canActivate: () => true })
    .overrideGuard(UnconstructedDynamicQueueGuard)
    .useValue({
      canActivate: () => {
        dynamicQueueGuardOverridden = true;
        return true;
      },
    })
    .useMocker(mockAuthService)
    .compile();
  const overriddenDynamicGuardApp =
    overriddenDynamicGuardModule.createNestApplication();
  overriddenDynamicGuardApp.useLogger(false);
  try {
    await overriddenDynamicGuardApp.init();
    vi.spyOn(
      overriddenDynamicGuardModule.get(JobService),
      "getUserJob",
    ).mockResolvedValueOnce(null);
    const res = await request(overriddenDynamicGuardApp.getHttpServer())
      .post("/graphql")
      .send({
        query: '{ userJob(id: "00000000-0000-0000-0000-000000000002") { id } }',
      });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { userJob: null } });
    expect(dynamicQueueGuardOverridden).toBe(true);
  } finally {
    await overriddenDynamicGuardApp.close();
  }
});
