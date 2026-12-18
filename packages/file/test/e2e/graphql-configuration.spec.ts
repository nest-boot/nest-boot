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
  GraphQLForbiddenError,
  GraphQLModule,
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
  GraphQLSchemaHost,
  ObjectType,
  Query,
  Resolver,
} from "@nest-boot/graphql";
import {
  countPrecisionEnum,
  orderDirectionEnum,
} from "@nest-boot/graphql-connection";
import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  Module,
  SetMetadata,
} from "@nestjs/common";
import { APP_GUARD, Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { isEnumType, isObjectType } from "graphql";
import request from "supertest";

import { fileStatusEnum } from "../../src/enums/file-status.enum.js";
import { FILE_REFERENCE_OWNERS } from "../../src/file.constants.js";
import {
  FileModule,
  HasWorkspaceFileReferences,
  mixinUserFileReferences,
  mixinWorkspaceFileReferences,
  UserFileModule,
  UserFileReferenceOwnerResolver,
  UserFileService,
  WorkspaceFileModule,
  WorkspaceFileReferenceOwnerResolver,
  WorkspaceFileService,
} from "../../src/index.js";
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

    class PublishedNoteBase extends mixinWorkspaceFileReferences(
      mixinWorkspace(BaseEntity),
    ) {}

    @ObjectType("PublishedNote", {
      implements: () => [HasWorkspaceFileReferences],
    })
    @Entity()
    class PublicNote extends PublishedNoteBase {}

    @ObjectType("PersonalDraft")
    @Entity()
    class PersonalDraft extends mixinUserFileReferences(
      mixinUser(BaseEntity),
    ) {}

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

    const schemaBuilder = await Test.createTestingModule({
      imports: [
        GraphQLSchemaBuilderModule,
        GraphQLModule.forFeature({
          enums: [fileStatusEnum, countPrecisionEnum, orderDirectionEnum],
        }),
      ],
    }).compile();
    try {
      const factory = schemaBuilder.get(GraphQLSchemaFactory);
      const rootSchema = await factory.create([NoteResolver]);
      const schema = await factory.create([
        NoteResolver,
        UserFileReferenceOwnerResolver,
        WorkspaceFileReferenceOwnerResolver,
      ]);
      for (const typeName of ["PublishedNote", "PersonalDraft"]) {
        const rootType = rootSchema.getType(typeName);
        expect(
          isObjectType(rootType) && rootType.getFields().files,
        ).toBeTruthy();
        const type = schema.getType(typeName);
        expect(
          isObjectType(type) &&
            type.getFields().files.args.map(({ name }) => name),
        ).toEqual(expect.arrayContaining(["first", "after", "last", "before"]));
      }
    } finally {
      await schemaBuilder.close();
    }

    const guardedHandlers = new Set<string>();
    const module = await Test.createTestingModule({
      imports: [
        FileTestModule,
        AuthModule.forRoot({ features: { workspace: { enabled: true } } }),
        FileModule.forRoot(testStorage),
        DatabaseModule.forFeature({
          entities: [InternalNote, PublicNote, PersonalDraft],
        }),
        WorkspaceFileModule.forFeature([InternalNote, PublicNote]),
        UserFileModule.forFeature([PersonalDraft]),
        GraphQLModule.forRoot({
          autoSchemaFile: true,
          fieldResolverEnhancers: ["guards"],
          graphiql: false,
        }),
      ],
      providers: [
        NoteResolver,
        {
          provide: APP_GUARD,
          useFactory: () => ({
            canActivate(context: ExecutionContext) {
              guardedHandlers.add(context.getHandler().name);
              return true;
            },
          }),
        },
      ],
    })
      .overrideProvider(AuthGuard)
      .useValue({ canActivate: () => true })
      .compile();
    const app = module.createNestApplication();
    try {
      await app.init();
      expect(
        module.get(FILE_REFERENCE_OWNERS, { strict: false, each: true }).flat(),
      ).toEqual(
        expect.arrayContaining([InternalNote, PublicNote, PersonalDraft]),
      );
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
            note { files(first: 2, after: "workspace-cursor") { edges { cursor } } }
            draft { files(last: 3, before: "user-cursor") { edges { cursor } } }
          }`,
        })
        .expect(200);
      expect(ownerFilesResponse.body.errors).toBeUndefined();
      expect(ownerFilesResponse.body.data).toEqual({
        note: { files: { edges: [] } },
        draft: { files: { edges: [] } },
      });
      expect(listWorkspaceSpy).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ first: 2, after: "workspace-cursor" }),
        undefined,
        { owner: expect.any(PublicNote) },
      );
      expect(listUserSpy).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ last: 3, before: "user-cursor" }),
        undefined,
        { owner: expect.any(PersonalDraft) },
      );
      expect(guardedHandlers).toContain("files");
    } finally {
      await app.close();
    }
  });

  it("applies the global guard to uploads with default decorators and omits workspace mutations unless WorkspaceFileModule is imported", async () => {
    @Entity()
    class StorageNote extends mixinUserFileReferences(mixinUser(BaseEntity)) {}

    const directRef = await Test.createTestingModule({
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
        UserFileModule.forFeature([StorageNote]),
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
      await directApp.close();
    }
  });

  it("exposes only the imported file scope module and rejects mismatched forFeature owners", async () => {
    @ObjectType("DisabledWorkspaceNote")
    @Entity()
    class DisabledWorkspaceNote extends mixinWorkspace(BaseEntity) {}

    @ObjectType("EnabledUserNote")
    @Entity()
    class EnabledUserNote extends mixinUserFileReferences(
      mixinUser(BaseEntity),
    ) {}

    expect(() =>
      UserFileModule.forFeature([DisabledWorkspaceNote as never]),
    ).toThrow(
      'File reference owner "DisabledWorkspaceNote" belongs to the "workspace" scope',
    );
    expect(() =>
      WorkspaceFileModule.forFeature([EnabledUserNote as never]),
    ).toThrow(
      'File reference owner "EnabledUserNote" belongs to the "user" scope',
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

    const scopedRef = await Test.createTestingModule({
      imports: [
        FileTestModule,
        AuthModule.forRoot(),
        FileModule.forRoot(testStorage),
        DatabaseModule.forFeature({
          entities: [DisabledWorkspaceNote, EnabledUserNote],
        }),
        UserFileModule.forFeature([EnabledUserNote]),
        GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false }),
      ],
      providers: [MixedScopeResolver],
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
      expect(userNoteFields.files).toBeDefined();
      expect(workspaceNoteFields.files).toBeUndefined();
    } finally {
      await scopedApp.close();
    }
  });

  it("mounts temporary upload without enabling user or workspace file GraphQL APIs", async () => {
    const standaloneRef = await Test.createTestingModule({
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
      expect(schema.getType("FileStatus")).toBeUndefined();
      expect(schema.getType("UserFile")).toBeUndefined();
      expect(schema.getType("WorkspaceFile")).toBeUndefined();
    } finally {
      await standaloneApp.close();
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

    const decoratedRef = await Test.createTestingModule({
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
});
