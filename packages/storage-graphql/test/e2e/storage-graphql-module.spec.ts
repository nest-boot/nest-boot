import {
  GraphQLForbiddenError,
  GraphQLModule,
  GraphQLSchemaHost,
  Query,
  Resolver,
} from "@nest-boot/graphql";
import { StorageModule, StorageService } from "@nest-boot/storage";
import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  Module,
  SetMetadata,
} from "@nestjs/common";
import { APP_GUARD, Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import request from "supertest";

import { TemporaryFileUploadResolver } from "../../src/resolvers/temporary-file-upload.resolver.js";
import { StorageGraphQLModule } from "../../src/storage-graphql.module.js";

const ALLOW_UPLOAD_KEY = "test:allowUpload";
const AllowUpload = () => SetMetadata(ALLOW_UPLOAD_KEY, true);

@Injectable()
class UploadMetaGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (
      this.reflector.getAllAndOverride<boolean>(ALLOW_UPLOAD_KEY, [
        context.getHandler(),
        context.getClass(),
      ])
    ) {
      return true;
    }
    throw new GraphQLForbiddenError("Upload guard blocked");
  }
}

@AllowUpload()
@Resolver()
class HealthQueryResolver {
  @Query(() => String)
  ok(): string {
    return "ok";
  }
}

describe("StorageGraphQLModule", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("supports direct, forRoot, and forRootAsync registrations with custom decorators and include scoping", async () => {
    const directRef = await Test.createTestingModule({
      imports: [
        StorageModule.forRoot({
          accessKeyId: "access-key",
          bucket: "test-bucket",
          endpointUrl: "http://localhost:9000",
          forcePathStyle: true,
          region: "us-east-1",
          secretAccessKey: "secret-key",
        }),
        GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false }),
        StorageGraphQLModule,
      ],
      providers: [
        HealthQueryResolver,
        { provide: APP_GUARD, useClass: UploadMetaGuard },
      ],
    }).compile();
    const directApp = directRef.createNestApplication();
    directApp.useLogger(false);
    try {
      await directApp.init();
      expect(directRef.get(StorageService)).toBeInstanceOf(StorageService);
      expect(directRef.get(TemporaryFileUploadResolver)).toBeInstanceOf(
        TemporaryFileUploadResolver,
      );
      expect(
        directRef
          .select(StorageGraphQLModule)
          .get(TemporaryFileUploadResolver, { strict: false }),
      ).toBeInstanceOf(TemporaryFileUploadResolver);
      expect(
        directRef.get(GraphQLSchemaHost).schema.getMutationType()?.getFields()
          .createTemporaryFileUploads,
      ).toBeDefined();

      // Default decorators=[] respects global APP_GUARD.
      const blocked = await request(directApp.getHttpServer())
        .post("/graphql")
        .send({
          query:
            'mutation { createTemporaryFileUploads(input: [{ name: "a.png", fileSize: 10, mimeType: "image/png" }]) { url } }',
        })
        .expect(200);
      expect(blocked.body.errors?.[0]?.message).toBe("Upload guard blocked");
    } finally {
      await directApp.close();
    }

    const decoratedRef = await Test.createTestingModule({
      imports: [
        StorageModule.forRoot({
          accessKeyId: "access-key",
          bucket: "test-bucket",
          endpointUrl: "http://localhost:9000",
          forcePathStyle: true,
          region: "us-east-1",
          secretAccessKey: "secret-key",
        }),
        GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false }),
        StorageGraphQLModule.forRootAsync({
          useFactory: async () => {
            await new Promise<void>((resolve) => setImmediate(resolve));
            return { decorators: [AllowUpload()] };
          },
        }),
      ],
      providers: [
        HealthQueryResolver,
        { provide: APP_GUARD, useClass: UploadMetaGuard },
      ],
    }).compile();
    const decoratedApp = decoratedRef.createNestApplication();
    decoratedApp.useLogger(false);
    try {
      await decoratedApp.init();
      const allowed = await request(decoratedApp.getHttpServer())
        .post("/graphql")
        .send({
          query:
            'mutation { createTemporaryFileUploads(input: [{ name: "a.png", fileSize: 10, mimeType: "image/png" }]) { url } }',
        })
        .expect(200);
      expect(allowed.body.errors).toBeUndefined();
      expect(allowed.body.data?.createTemporaryFileUploads).toHaveLength(1);
    } finally {
      await decoratedApp.close();
    }

    @Module({
      imports: [StorageGraphQLModule],
      providers: [HealthQueryResolver],
    })
    class FeatureImportingBareModule {}

    vi.stubEnv("STORAGE_BUCKET", "test-bucket");

    const includedRef = await Test.createTestingModule({
      imports: [
        FeatureImportingBareModule,
        GraphQLModule.forRoot({
          autoSchemaFile: true,
          graphiql: false,
          include: [FeatureImportingBareModule],
        }),
      ],
    }).compile();
    const includedApp = includedRef.createNestApplication();
    includedApp.useLogger(false);
    try {
      await includedApp.init();
      expect(
        includedRef.get(GraphQLSchemaHost).schema.getMutationType()?.getFields()
          .createTemporaryFileUploads,
      ).toBeDefined();
    } finally {
      await includedApp.close();
    }

    @Module({
      imports: [StorageGraphQLModule.forRoot({ decorators: [AllowUpload()] })],
      providers: [HealthQueryResolver],
      exports: [StorageGraphQLModule],
    })
    class FeatureImportingConfiguredModule {}

    const configuredIncludedRef = await Test.createTestingModule({
      imports: [
        FeatureImportingConfiguredModule,
        StorageModule.forRoot({
          accessKeyId: "access-key",
          bucket: "test-bucket",
          endpointUrl: "http://localhost:9000",
          forcePathStyle: true,
          region: "us-east-1",
          secretAccessKey: "secret-key",
        }),
        GraphQLModule.forRoot({
          autoSchemaFile: true,
          graphiql: false,
          include: [FeatureImportingConfiguredModule],
        }),
      ],
      providers: [{ provide: APP_GUARD, useClass: UploadMetaGuard }],
    }).compile();
    const configuredIncludedApp = configuredIncludedRef.createNestApplication();
    configuredIncludedApp.useLogger(false);
    try {
      await configuredIncludedApp.init();
      const allowedIncluded = await request(
        configuredIncludedApp.getHttpServer(),
      )
        .post("/graphql")
        .send({
          query:
            'mutation { createTemporaryFileUploads(input: [{ name: "a.png", fileSize: 10, mimeType: "image/png" }]) { url } }',
        })
        .expect(200);
      expect(allowedIncluded.body.errors).toBeUndefined();
      expect(
        allowedIncluded.body.data?.createTemporaryFileUploads,
      ).toHaveLength(1);
    } finally {
      await configuredIncludedApp.close();
    }

    await expect(
      Test.createTestingModule({
        imports: [
          StorageModule.forRoot({ bucket: "test-bucket" }),
          StorageGraphQLModule.forRoot(null as never),
        ],
      }).compile(),
    ).rejects.toThrow("Storage GraphQL options must be an object");

    await expect(
      Test.createTestingModule({
        imports: [
          StorageModule.forRoot({ bucket: "test-bucket" }),
          StorageGraphQLModule.forRootAsync({
            useFactory: () => null as never,
          }),
        ],
      }).compile(),
    ).rejects.toThrow("Storage GraphQL options must be an object");
  });
});
