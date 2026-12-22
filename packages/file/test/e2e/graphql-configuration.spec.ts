import { Entity } from "@mikro-orm/decorators/legacy";
import {
  AuthGuard,
  AuthModule,
  mixinUser,
  mixinWorkspace,
  Public,
} from "@nest-boot/auth";
import { BaseEntity, DatabaseModule } from "@nest-boot/database";
import {
  GraphQLModule,
  GraphQLSchemaHost,
  ObjectType,
  Query,
  Resolver,
} from "@nest-boot/graphql";
import { QueueManager } from "@nest-boot/queue";
import { ScheduleRegistry } from "@nest-boot/schedule";
import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  type INestApplication,
  Injectable,
  Module,
  SetMetadata,
} from "@nestjs/common";
import { APP_GUARD, Reflector } from "@nestjs/core";
import { Test, type TestingModuleBuilder } from "@nestjs/testing";
import { isEnumType } from "graphql";
import request from "supertest";

import { FILE_ATTACHMENT_ENTITIES } from "../../src/file.constants.js";
import {
  FileModule,
  mixinUserFile,
  mixinWorkspaceFile,
  WorkspaceFileService,
} from "../../src/index.js";
import { FileRepository } from "../../src/repositories/file.repository.js";
import { UserFileRepository } from "../../src/repositories/user-file.repository.js";
import { WorkspaceFileRepository } from "../../src/repositories/workspace-file.repository.js";
import { FileStorageService } from "../../src/services/file-storage.service.js";
import { FileTestModule } from "../fixtures/file-test.module.js";

const testStorage = {
  s3: {
    bucket: "test-bucket",
    region: "us-east-1",
    accessKeyId: "access-key",
    secretAccessKey: "secret-key",
  },
};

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
    throw new ForbiddenException("Upload guard blocked");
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

/**
 * Disables Redis-backed queue and schedule bootstrap for in-memory GraphQL tests.
 * @param builder - Nest testing module builder.
 * @returns Compiled testing module.
 */
function compileWithoutRedis(builder: TestingModuleBuilder) {
  return builder
    .overrideProvider(QueueManager)
    .useValue({ getQueues: () => [], waitForStop: () => Promise.resolve() })
    .overrideProvider(ScheduleRegistry)
    .useValue({ get: () => undefined })
    .compile();
}

describe("FileModule GraphQL registration", () => {
  it("registers file attachments without injecting fields into domain objects", async () => {
    @Entity()
    class InternalNote extends mixinWorkspace(BaseEntity) {}

    @ObjectType("PublishedNote")
    @Entity()
    class PublicNote extends mixinWorkspace(BaseEntity) {}
    @ObjectType("PersonalDraft")
    @Entity()
    class PersonalDraft extends mixinUser(BaseEntity) {}
    @Entity()
    class PublicNoteCover extends mixinWorkspaceFile(BaseEntity) {}
    @Entity()
    class PersonalDraftFile extends mixinUserFile(BaseEntity) {}

    @Public()
    @Resolver()
    class NoteResolver {
      @Query(() => PublicNote)
      note() {
        return new PublicNote();
      }

      @Query(() => PersonalDraft)
      draft() {
        return new PersonalDraft();
      }
    }

    const module = await compileWithoutRedis(
      Test.createTestingModule({
        imports: [
          FileTestModule,
          AuthModule.forRoot({ features: { workspace: { enabled: true } } }),
          FileModule.forRoot(testStorage),
          DatabaseModule.forFeature({
            entities: [InternalNote, PublicNote, PersonalDraft],
          }),
          FileModule.forFeature([PublicNoteCover, PersonalDraftFile]),
          GraphQLModule.forRoot({
            autoSchemaFile: true,
            graphiql: false,
          }),
        ],
        providers: [NoteResolver],
      })
        .overrideProvider(AuthGuard)
        .useValue({ canActivate: () => true }),
    );
    let app: INestApplication | undefined;
    try {
      app = module.createNestApplication();
      await app.init();
      expect(module.get(FileRepository)).toBeInstanceOf(FileRepository);
      expect(module.get(UserFileRepository)).toBeInstanceOf(UserFileRepository);
      expect(module.get(WorkspaceFileRepository)).toBeInstanceOf(
        WorkspaceFileRepository,
      );
      expect(
        module
          .get(FILE_ATTACHMENT_ENTITIES, { strict: false, each: true })
          .flat(),
      ).toEqual([PublicNoteCover, PersonalDraftFile]);
      const response = await request(app.getHttpServer())
        .post("/graphql")
        .send({
          query: `{
            visible: __type(name: "PublishedNote") { fields { name type { ofType { name } } } }
            personal: __type(name: "PersonalDraft") { fields { name type { ofType { name } } } }
            internal: __type(name: "InternalNote") { name }
            rawFile: __type(name: "File") { name }
            userFile: __type(name: "UserFile") { fields { name } }
            workspaceFile: __type(name: "WorkspaceFile") { fields { name } }
            user: __type(name: "User") { fields { name } }
            workspace: __type(name: "Workspace") { fields { name } }
          }`,
        })
        .expect(200);
      expect(response.body.errors).toBeUndefined();
      for (const note of [
        response.body.data.visible,
        response.body.data.personal,
      ]) {
        expect(note.fields).not.toContainEqual(
          expect.objectContaining({ name: "files" }),
        );
      }
      expect(response.body.data.internal).toBeNull();
      expect(response.body.data.rawFile).toBeNull();
      for (const { fields } of [
        response.body.data.userFile,
        response.body.data.workspaceFile,
      ]) {
        for (const name of ["kind", "originalSource", "storageKey"]) {
          expect(fields).not.toContainEqual({ name });
        }
      }
      expect(response.body.data.userFile.fields).not.toContainEqual({
        name: "createdBy",
      });
      expect(response.body.data.userFile.fields).toContainEqual({
        name: "status",
      });
      expect(response.body.data.workspaceFile.fields).toContainEqual({
        name: "createdBy",
      });
      expect(response.body.data.user.fields).toEqual(
        expect.arrayContaining([{ name: "file" }, { name: "files" }]),
      );
      expect(response.body.data.workspace.fields).toEqual(
        expect.arrayContaining([{ name: "file" }, { name: "files" }]),
      );
    } finally {
      await (app?.close() ?? module.close());
    }
  });

  it("applies the global guard to uploads with default decorators and omits workspace mutations unless WorkspaceFileModule is imported", async () => {
    @Entity()
    class StorageNote extends mixinUser(BaseEntity) {}

    @Entity()
    class StorageNoteFile extends mixinUserFile(BaseEntity) {}
    const directRef = await compileWithoutRedis(
      Test.createTestingModule({
        imports: [
          FileTestModule,
          AuthModule.forRoot(),
          FileModule.forRoot({
            s3: {
              accessKeyId: "access-key",
              bucket: "test-bucket",
              endpointUrl: "http://localhost:9000",
              forcePathStyle: true,
              region: "us-east-1",
              secretAccessKey: "secret-key",
            },
          }),
          DatabaseModule.forFeature({ entities: [StorageNote] }),
          FileModule.forFeature([StorageNoteFile]),
          GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false }),
        ],
        providers: [
          HealthQueryResolver,
          { provide: APP_GUARD, useClass: UploadMetaGuard },
        ],
      }),
    );
    let directApp: INestApplication | undefined;
    try {
      directApp = directRef.createNestApplication();
      directApp.useLogger(false);
      await directApp.init();
      expect(directRef.get(FileStorageService)).toBeInstanceOf(
        FileStorageService,
      );
      const schema = directRef.get(GraphQLSchemaHost).schema;
      expect(
        schema.getMutationType()?.getFields().createTemporaryFileUploads,
      ).toBeDefined();
      expect(
        schema.getMutationType()?.getFields().createUserFile,
      ).toBeDefined();
      // With workspace scope disabled, workspace file types and mutations are omitted.
      expect(
        schema.getMutationType()?.getFields().createWorkspaceFile,
      ).toBeUndefined();
      expect(schema.getType("WorkspaceFile")).toBeUndefined();
      expect(() => directRef.get(WorkspaceFileService)).toThrow();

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
      await (directApp?.close() ?? directRef.close());
    }
  });

  it("exposes only the imported file scope module and rejects owner classes in forFeature", async () => {
    @ObjectType("DisabledWorkspaceNote")
    @Entity()
    class DisabledWorkspaceNote extends mixinWorkspace(BaseEntity) {}

    @ObjectType("EnabledUserNote")
    @Entity()
    class EnabledUserNote extends mixinUser(BaseEntity) {}

    @Entity()
    class EnabledUserNoteFile extends mixinUserFile(BaseEntity) {}
    expect(() => FileModule.forFeature([EnabledUserNote as never])).toThrow(
      /attachment entity/,
    );

    @Resolver()
    class MixedScopeResolver {
      @Query(() => DisabledWorkspaceNote)
      workspaceNote() {
        return new DisabledWorkspaceNote();
      }

      @Query(() => EnabledUserNote)
      userNote() {
        return new EnabledUserNote();
      }
    }

    const scopedRef = await compileWithoutRedis(
      Test.createTestingModule({
        imports: [
          FileTestModule,
          AuthModule.forRoot(),
          FileModule.forRoot(testStorage),
          DatabaseModule.forFeature({
            entities: [DisabledWorkspaceNote, EnabledUserNote],
          }),
          FileModule.forFeature([EnabledUserNoteFile]),
          GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false }),
        ],
        providers: [MixedScopeResolver],
      }),
    );
    let scopedApp: INestApplication | undefined;
    try {
      scopedApp = scopedRef.createNestApplication();
      await scopedApp.init();
      expect(scopedRef.get(UserFileRepository)).toBeInstanceOf(
        UserFileRepository,
      );
      expect(() => scopedRef.get(WorkspaceFileRepository)).toThrow();
      const schema = scopedRef.get(GraphQLSchemaHost).schema;
      expect(
        schema.getMutationType()?.getFields().createUserFile,
      ).toBeDefined();
      expect(
        schema.getMutationType()?.getFields().createWorkspaceFile,
      ).toBeUndefined();
      const status = schema.getType("FileStatus");
      assert(isEnumType(status));
      expect(status.coerceOutputValue("ready")).toBe("READY");
      expect(schema.getType("WorkspaceFile")).toBeUndefined();
      const userNoteFields = (
        schema.getType("EnabledUserNote") as {
          getFields(): Record<string, unknown>;
        }
      ).getFields();
      const workspaceNoteFields = (
        schema.getType("DisabledWorkspaceNote") as {
          getFields(): Record<string, unknown>;
        }
      ).getFields();
      expect(userNoteFields.files).toBeUndefined();
      expect(workspaceNoteFields.files).toBeUndefined();
    } finally {
      await (scopedApp?.close() ?? scopedRef.close());
    }
  });

  it("mounts temporary upload without enabling user or workspace file GraphQL APIs", async () => {
    const standaloneRef = await compileWithoutRedis(
      Test.createTestingModule({
        imports: [
          FileTestModule,
          AuthModule.forRoot(),
          FileModule.forRoot({
            ...testStorage,
            fileRedirectController: undefined,
            temporaryFileUploadResolver: undefined,
          }),
          GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false }),
        ],
        providers: [HealthQueryResolver],
      }),
    );
    let standaloneApp: INestApplication | undefined;
    try {
      standaloneApp = standaloneRef.createNestApplication();
      await standaloneApp.init();
      const schema = standaloneRef.get(GraphQLSchemaHost).schema;
      expect(
        schema.getMutationType()?.getFields().createTemporaryFileUploads,
      ).toBeDefined();
      expect(
        schema.getMutationType()?.getFields().createUserFile,
      ).toBeUndefined();
      expect(
        schema.getMutationType()?.getFields().createWorkspaceFile,
      ).toBeUndefined();
      expect(schema.getType("FileStatus")).toBeUndefined();
      expect(schema.getType("UserFile")).toBeUndefined();
      expect(schema.getType("WorkspaceFile")).toBeUndefined();
    } finally {
      await (standaloneApp?.close() ?? standaloneRef.close());
    }
  });

  it("presigns uploads with async options and custom decorators", async () => {
    @Module({
      imports: [
        FileModule.forRootAsync({
          temporaryFileUploadResolver: {
            decorators: [Public(), AllowUpload()],
          },
          useFactory: async () => {
            await new Promise<void>((resolve) => setImmediate(resolve));
            return {
              s3: {
                ...testStorage.s3,
                endpointUrl: "http://localhost:9000",
                forcePathStyle: true,
              },
              upload: {
                limits: [{ fileSize: 1024, mimeTypes: ["image/*"] }],
              },
            };
          },
        }),
      ],
      providers: [HealthQueryResolver],
    })
    class UploadModule {}

    const decoratedRef = await compileWithoutRedis(
      Test.createTestingModule({
        imports: [
          FileTestModule,
          AuthModule.forRoot(),
          UploadModule,
          GraphQLModule.forRoot({
            autoSchemaFile: true,
            graphiql: false,
          }),
        ],
        providers: [{ provide: APP_GUARD, useClass: UploadMetaGuard }],
      }),
    );
    let decoratedApp: INestApplication | undefined;
    try {
      decoratedApp = decoratedRef.createNestApplication();
      decoratedApp.useLogger(false);
      await decoratedApp.init();
      const allowed = await request(decoratedApp.getHttpServer())
        .post("/graphql")
        .send({
          query: /* GraphQL */ `
            mutation CreateTemporaryFileUploads(
              $input: [TemporaryFileUploadInput!]!
            ) {
              createTemporaryFileUploads(input: $input) {
                __typename
                url
                resourceUrl
                fields {
                  name
                  value
                }
              }
            }
          `,
          variables: {
            input: [
              {
                fileSize: 512,
                mimeType: "image/png",
                name: "avatar.png",
              },
            ],
          },
        })
        .expect(200);
      expect(allowed.body.errors).toBeUndefined();
      expect(allowed.body.data?.createTemporaryFileUploads).toHaveLength(1);
      const [uploadTarget] = allowed.body.data.createTemporaryFileUploads;
      expect(uploadTarget.__typename).toBe("TemporaryFileUpload");
      expect(uploadTarget.url).toContain("localhost:9000/test-bucket");
      expect(uploadTarget.resourceUrl).toContain(
        "http://localhost:9000/test-bucket/tmp/",
      );
      expect(uploadTarget.fields).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ name: "key" }),
          { name: "Content-Type", value: "image/png" },
        ]),
      );
    } finally {
      await (decoratedApp?.close() ?? decoratedRef.close());
    }
  });
});
