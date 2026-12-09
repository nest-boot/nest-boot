import { Entity } from "@mikro-orm/decorators/legacy";
import { AuthModule, mixinUser, mixinWorkspace, Public } from "@nest-boot/auth";
import { BaseEntity, DatabaseModule } from "@nest-boot/database";
import {
  GraphQLForbiddenError,
  GraphQLModule,
  GraphQLSchemaHost,
  ObjectType,
  Query,
  Resolver,
} from "@nest-boot/graphql";
import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  Module,
  Scope,
  SetMetadata,
} from "@nestjs/common";
import { APP_GUARD, Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import request from "supertest";

import { FILE_REFERENCE_OWNERS } from "../../src/file.constants.js";
import {
  FileModule,
  FileService,
  UserFileService,
  WorkspaceFileService,
} from "../../src/index.js";
import { TemporaryFileUploadResolver } from "../../src/resolvers/temporary-file-upload.resolver.js";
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

describe("FileModule GraphQL registration", () => {
  it("registers user and workspace reference owners and exposes scoped file views without the ORM entity", async () => {
    @Entity()
    class InternalNote extends mixinWorkspace(BaseEntity) {}

    @ObjectType("PublishedNote")
    @Entity()
    class PublicNote extends mixinWorkspace(BaseEntity) {}

    @ObjectType("PersonalDraft")
    @Entity()
    class PersonalDraft extends mixinUser(BaseEntity) {}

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

    const module = await Test.createTestingModule({
      imports: [
        FileTestModule,
        AuthModule.forRoot({ workspace: { enabled: true } }),
        FileModule.forRoot(testStorage),
        DatabaseModule.forFeature({
          entities: [InternalNote, PublicNote, PersonalDraft],
        }),
        FileModule.forFeature([InternalNote, PublicNote, PersonalDraft]),
        GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false }),
      ],
      providers: [NoteResolver],
    }).compile();
    const app = module.createNestApplication();
    try {
      await app.init();
      expect(module.get(FILE_REFERENCE_OWNERS)).toEqual([
        InternalNote,
        PublicNote,
        PersonalDraft,
      ]);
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
      expect(response.body.data.visible.fields).toContainEqual({
        name: "files",
        type: { ofType: { name: "WorkspaceFileConnection" } },
      });
      expect(response.body.data.personal.fields).toContainEqual({
        name: "files",
        type: { ofType: { name: "UserFileConnection" } },
      });
      expect(response.body.data.internal).toBeNull();
      expect(response.body.data.rawFile).toBeNull();
      expect(response.body.data.userFile.fields).not.toContainEqual({
        name: "storageKey",
      });
      expect(response.body.data.userFile.fields).not.toContainEqual({
        name: "createdBy",
      });
      expect(response.body.data.userFile.fields).toContainEqual({
        name: "status",
      });
      expect(response.body.data.workspaceFile.fields).not.toContainEqual({
        name: "storageKey",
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

      const emptyPage = {
        edges: [],
        pageInfo: {
          hasNextPage: false,
          hasPreviousPage: false,
          startCursor: null,
          endCursor: null,
        },
      };
      const listWorkspaceSpy = vi
        .spyOn(module.get(WorkspaceFileService), "listWorkspaceFiles")
        .mockResolvedValue(emptyPage);
      const listUserSpy = vi
        .spyOn(module.get(UserFileService), "listUserFiles")
        .mockResolvedValue(emptyPage);
      const ownerFilesResponse = await request(app.getHttpServer())
        .post("/graphql")
        .send({
          query: `{
            note { files { edges { cursor } } }
            draft { files { edges { cursor } } }
          }`,
        })
        .expect(200);
      expect(ownerFilesResponse.body.errors).toBeUndefined();
      expect(ownerFilesResponse.body.data).toEqual({
        note: { files: { edges: [] } },
        draft: { files: { edges: [] } },
      });
      expect(listWorkspaceSpy).toHaveBeenCalledOnce();
      expect(listUserSpy).toHaveBeenCalledOnce();
    } finally {
      await app.close();
    }
  });

  it("starts FileModule without a GraphQL HTTP endpoint", async () => {
    const module = await Test.createTestingModule({
      imports: [
        FileTestModule,
        FileModule.forRoot({ s3: { bucket: "test-bucket" } }),
      ],
    }).compile();
    const app = module.createNestApplication();
    try {
      await app.init();
      expect(app.get(FileService)).toBeInstanceOf(FileService);
      await request(app.getHttpServer())
        .post("/graphql")
        .send({ query: "{ __typename }" })
        .expect(404);
    } finally {
      await app.close();
    }
  });

  it("applies the global guard to uploads with default decorators and omits workspace mutations without workspace Auth", async () => {
    const directRef = await Test.createTestingModule({
      imports: [
        FileTestModule,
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
        GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false }),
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
      expect(directRef.get(FileStorageService)).toBeInstanceOf(
        FileStorageService,
      );
      expect(directRef.get(TemporaryFileUploadResolver)).toBeInstanceOf(
        TemporaryFileUploadResolver,
      );
      const schema = directRef.get(GraphQLSchemaHost).schema;
      expect(
        schema.getMutationType()?.getFields().createTemporaryFileUploads,
      ).toBeDefined();
      expect(
        schema.getMutationType()?.getFields().createUserFile,
      ).toBeDefined();
      // Without workspace Auth enabled, workspace file types and mutations are omitted.
      expect(
        schema.getMutationType()?.getFields().createWorkspaceFile,
      ).toBeUndefined();
      expect(schema.getType("WorkspaceFile")).toBeUndefined();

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
  });

  it("ignores registered reference owners from a disabled scope while exposing the enabled scope", async () => {
    @ObjectType("DisabledWorkspaceNote")
    @Entity()
    class DisabledWorkspaceNote extends mixinWorkspace(BaseEntity) {}

    @ObjectType("EnabledUserNote")
    @Entity()
    class EnabledUserNote extends mixinUser(BaseEntity) {}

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

    const scopedRef = await Test.createTestingModule({
      imports: [
        FileTestModule,
        FileModule.forRoot({
          ...testStorage,
          workspace: { enabled: false },
        }),
        DatabaseModule.forFeature({
          entities: [DisabledWorkspaceNote, EnabledUserNote],
        }),
        FileModule.forFeature([DisabledWorkspaceNote, EnabledUserNote]),
        GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false }),
      ],
      providers: [
        MixedScopeResolver,
        { provide: APP_GUARD, scope: Scope.REQUEST, useClass: UploadMetaGuard },
      ],
    }).compile();
    const scopedApp = scopedRef.createNestApplication();
    try {
      await scopedApp.init();
      const schema = scopedRef.get(GraphQLSchemaHost).schema;
      expect(
        schema.getMutationType()?.getFields().createUserFile,
      ).toBeDefined();
      expect(
        schema.getMutationType()?.getFields().createWorkspaceFile,
      ).toBeUndefined();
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
      expect(userNoteFields.files).toBeDefined();
      expect(workspaceNoteFields.files).toBeUndefined();
    } finally {
      await scopedApp.close();
    }
  });

  it("omits both user and workspace file GraphQL APIs when disabled in FileModuleOptions", async () => {
    const standaloneRef = await Test.createTestingModule({
      imports: [
        FileTestModule,
        FileModule.forRoot({
          ...testStorage,
          user: { enabled: false },
          workspace: { enabled: false },
        }),
        GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false }),
      ],
      providers: [HealthQueryResolver],
    }).compile();
    const standaloneApp = standaloneRef.createNestApplication();
    try {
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
      expect(schema.getType("UserFile")).toBeUndefined();
      expect(schema.getType("WorkspaceFile")).toBeUndefined();
    } finally {
      await standaloneApp.close();
    }
  });

  it("applies custom upload decorators from forRootAsync and returns presigned upload targets", async () => {
    const decoratedRef = await Test.createTestingModule({
      imports: [
        FileTestModule,
        GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false }),
        FileModule.forRootAsync({
          useFactory: async () => {
            await new Promise<void>((resolve) => setImmediate(resolve));
            return {
              s3: {
                ...testStorage.s3,
                endpointUrl: "http://localhost:9000",
                forcePathStyle: true,
              },
              upload: {
                decorators: [Public(), AllowUpload()],
                limits: [{ fileSize: 1024, mimeTypes: ["image/*"] }],
              },
            };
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
      await decoratedApp.close();
    }
  });

  it("includes resolvers from a directly imported FileModule", async () => {
    @Module({
      imports: [FileModule],
      providers: [HealthQueryResolver],
    })
    class FeatureImportingBareModule {}

    vi.stubEnv("S3_BUCKET", "test-bucket");
    const includedRef = await Test.createTestingModule({
      imports: [
        FileTestModule,
        FeatureImportingBareModule,
        GraphQLModule.forRoot({
          autoSchemaFile: true,
          graphiql: false,
          include: [FeatureImportingBareModule, FileModule],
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
      vi.unstubAllEnvs();
    }
  });

  it("includes resolvers with decorators from a configured FileModule", async () => {
    @Module({
      imports: [
        FileModule.forRoot({
          ...testStorage,
          upload: { decorators: [Public(), AllowUpload()] },
        }),
      ],
      providers: [HealthQueryResolver],
      exports: [FileModule],
    })
    class FeatureImportingConfiguredModule {}

    const configuredIncludedRef = await Test.createTestingModule({
      imports: [
        FileTestModule,
        FeatureImportingConfiguredModule,
        GraphQLModule.forRoot({
          autoSchemaFile: true,
          graphiql: false,
          include: [FeatureImportingConfiguredModule, FileModule],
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
  });

  it.each([
    [
      "forRoot",
      () => FileModule.forRoot({ ...testStorage, upload: null as never }),
    ],
    [
      "forRootAsync",
      () =>
        FileModule.forRootAsync({
          useFactory: () => ({ ...testStorage, upload: null as never }),
        }),
    ],
  ] as const)("rejects invalid upload options with %s", async (_, register) => {
    await expect(
      Test.createTestingModule({
        imports: [FileTestModule, register()],
      }).compile(),
    ).rejects.toThrow("File upload options must be an object");
  });
});
