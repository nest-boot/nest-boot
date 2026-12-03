import { EntityManager } from "@mikro-orm/core";
import { AuthGuard, AuthModule, WorkspaceService } from "@nest-boot/auth";
import { DatabaseModule } from "@nest-boot/database";
import {
  GraphQLForbiddenError,
  GraphQLModule,
  GraphQLSchemaHost,
} from "@nest-boot/graphql";
import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  Module,
  SetMetadata,
  UseGuards,
} from "@nestjs/common";
import { MODULE_METADATA } from "@nestjs/common/constants.js";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { isEnumType } from "graphql";
import request from "supertest";

import { JobProcessor } from "../../src/processors/job.processor.js";
import { QueueApiModule } from "../../src/queue-api.module.js";
import { QueueApiCoreModule } from "../../src/queue-api-core.module.js";
import { JobResolver } from "../../src/resolvers/job.resolver.js";
import { JobService } from "../../src/services/job.service.js";
import { mockAuthService } from "../auth.fixture.js";

@Module({})
class MockInfrastructureModule {}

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

it.each([true, false])(
  "registers the module with workspace enabled: %s",
  async (workspaceEnabled) => {
    const module = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false }),
        QueueApiModule,
      ],
      providers: workspaceEnabled
        ? []
        : [{ provide: WorkspaceService, useValue: null }],
    })
      .overrideModule(DatabaseModule)
      .useModule(MockInfrastructureModule)
      .overrideModule(AuthModule)
      .useModule(MockInfrastructureModule)
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .useMocker((token) =>
        token === EntityManager
          ? { getRepository: vi.fn() }
          : mockAuthService(token),
      )
      .compile();
    const app = module.createNestApplication();
    app.useLogger(false);
    try {
      await app.init();
      expect(module.get(JobService)).toBeInstanceOf(JobService);
      expect(module.get(JobResolver)).toBeInstanceOf(JobResolver);
      expect(
        module.select(QueueApiModule).get(JobService, { strict: false }),
      ).toBeInstanceOf(JobService);
      expect(
        module.select(QueueApiModule).get(JobResolver, { strict: false }),
      ).toBeInstanceOf(JobResolver);
      expect(module.get(JobProcessor)).toBeInstanceOf(JobProcessor);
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
      expect(schema.getQueryType()?.getFields()).not.toHaveProperty("job");
      expect(schema.getQueryType()?.getFields()).not.toHaveProperty("jobs");
      expect(schema.getType("Job")).toBeDefined();
      const orderField = schema.getType("JobOrderField");
      expect(
        orderField && isEnumType(orderField)
          ? orderField.getValues().map(({ name }) => name)
          : [],
      ).toEqual(["CREATED_AT"]);
    } finally {
      await app.close();
    }
  },
);

it("supports forRoot and forRootAsync custom decorators and dynamic guard overrides", async () => {
  const EXTRA_TAG_KEY = "test:queueApiExtra";
  const ExtraTag = () => SetMetadata(EXTRA_TAG_KEY, "configured-queue-tag");
  let observedTag: string | undefined;

  @Injectable()
  class ExtraTagGuard implements CanActivate {
    constructor(private readonly reflector: Reflector) {}

    canActivate(context: ExecutionContext): boolean {
      const tag = this.reflector.getAllAndOverride<string>(EXTRA_TAG_KEY, [
        context.getHandler(),
        context.getClass(),
      ]);
      observedTag = tag;
      if (tag === "configured-queue-tag") {
        return true;
      }
      throw new GraphQLForbiddenError("Missing extra tag");
    }
  }

  @Module({
    imports: [
      QueueApiModule.forRootAsync({
        useFactory: async () => {
          await new Promise<void>((resolve) => setImmediate(resolve));
          return {
            decorators: [ExtraTag(), UseGuards(ExtraTagGuard)],
          };
        },
      }),
    ],
    exports: [QueueApiModule],
  })
  class ReExportedQueueApiModule {}

  const decoratedModule = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({
        autoSchemaFile: true,
        graphiql: false,
        include: [QueueApiModule],
      }),
      ReExportedQueueApiModule,
    ],
  })
    .overrideModule(DatabaseModule)
    .useModule(MockInfrastructureModule)
    .overrideModule(AuthModule)
    .useModule(MockInfrastructureModule)
    .overrideGuard(AuthGuard)
    .useValue({ canActivate: () => true })
    .useMocker((token) =>
      token === EntityManager
        ? { getRepository: vi.fn() }
        : mockAuthService(token),
    )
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
      QueueApiModule.forRoot({
        decorators: [UseGuards(UnconstructedDynamicQueueGuard)],
      }),
    ],
  })
    .overrideModule(DatabaseModule)
    .useModule(MockInfrastructureModule)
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
    .useMocker((token) =>
      token === EntityManager
        ? { getRepository: vi.fn() }
        : mockAuthService(token),
    )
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

  await expect(
    Test.createTestingModule({
      imports: [QueueApiModule.forRoot(null as never)],
    })
      .overrideModule(DatabaseModule)
      .useModule(MockInfrastructureModule)
      .overrideModule(AuthModule)
      .useModule(MockInfrastructureModule)
      .useMocker((token) =>
        token === EntityManager
          ? { getRepository: vi.fn() }
          : mockAuthService(token),
      )
      .compile(),
  ).rejects.toThrow("Queue API options must be an object");
  await expect(
    Test.createTestingModule({
      imports: [
        QueueApiModule.forRootAsync({
          useFactory: () => null as never,
        }),
      ],
    })
      .overrideModule(DatabaseModule)
      .useModule(MockInfrastructureModule)
      .overrideModule(AuthModule)
      .useModule(MockInfrastructureModule)
      .useMocker((token) =>
        token === EntityManager
          ? { getRepository: vi.fn() }
          : mockAuthService(token),
      )
      .compile(),
  ).rejects.toThrow("Queue API options must be an object");
});

it("strongly imports DatabaseModule and AuthModule in QueueApiCoreModule", () => {
  expect(Reflect.getMetadata(MODULE_METADATA.IMPORTS, QueueApiModule)).toEqual([
    QueueApiCoreModule,
  ]);
  expect(
    Reflect.getMetadata(MODULE_METADATA.IMPORTS, QueueApiCoreModule),
  ).toEqual(expect.arrayContaining([DatabaseModule, AuthModule]));
});
