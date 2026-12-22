import { Readable } from "node:stream";

import {
  EntityManager,
  type Ref,
  ref,
  UnderscoreNamingStrategy,
} from "@mikro-orm/core";
import { Entity, ManyToOne } from "@mikro-orm/decorators/legacy";
import { MikroORM, PgliteDriver } from "@mikro-orm/pglite";
import {
  AuthAbility,
  mixinUser,
  mixinWorkspace,
  User,
  UserManyToOne,
  Workspace,
  WorkspaceManyToOne,
} from "@nest-boot/auth";
import {
  BaseEntity,
  DatabaseModule,
  getResourceOwnerType,
} from "@nest-boot/database";
import { QueueManager } from "@nest-boot/queue";
import { RequestContext } from "@nest-boot/request-context";
import { ScheduleRegistry } from "@nest-boot/schedule";
import { ModuleRef } from "@nestjs/core";
import { Test, type TestingModuleBuilder } from "@nestjs/testing";

import {
  createFileSchema,
  File,
  FileModule,
  FileStatus,
  mixinUserFile,
  mixinWorkspaceFile,
  UserFile,
  UserFileService,
  WorkspaceFile,
  WorkspaceFileModule,
  WorkspaceFileService,
} from "../../src/index.js";
import { FileRepository } from "../../src/repositories/file.repository.js";
import { FileLifecycleService } from "../../src/services/file-lifecycle.service.js";
import { FileStorageService } from "../../src/services/file-storage.service.js";

afterEach(() => {
  vi.restoreAllMocks();
});

/**
 * Compiles and initializes a Nest testing module with Redis queue/schedule bootstrap disabled.
 * @param builder - Nest testing module builder.
 * @returns Initialized Nest testing module.
 */
async function initApp(builder: TestingModuleBuilder) {
  const app = await builder
    .overrideProvider(QueueManager)
    .useValue({ getQueues: () => [], waitForStop: () => Promise.resolve() })
    .overrideProvider(ScheduleRegistry)
    .useValue({ get: () => undefined })
    .compile();
  try {
    await app.init();
    return app;
  } catch (error) {
    await app.close();
    throw error;
  }
}

@Entity()
class Document extends mixinWorkspace(BaseEntity) {}

@Entity()
class PersonalNote extends mixinUser(BaseEntity) {}

@Entity()
class DocumentFile extends mixinWorkspaceFile(BaseEntity) {
  @WorkspaceManyToOne(() => Document, { deleteRule: "cascade" })
  document!: Ref<Document>;
}
@Entity()
class PersonalNoteFile extends mixinUserFile(BaseEntity) {
  @UserManyToOne(() => PersonalNote, { deleteRule: "cascade" })
  note!: Ref<PersonalNote>;
}

@Entity()
class ProfileFile extends mixinUserFile(BaseEntity) {}
@Entity()
class SpaceFile extends mixinWorkspaceFile(BaseEntity) {}

it("registers user and workspace files, cascades references, and purges only orphaned or deleting files", async () => {
  const app = await initApp(
    Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [Document, PersonalNote],
        }),
        FileModule.forRootAsync({
          useFactory: () => ({ s3: { bucket: "test" } }),
        }),
        FileModule.forFeature([
          DocumentFile,
          PersonalNoteFile,
          ProfileFile,
          SpaceFile,
        ]),
      ],
    }),
  );
  try {
    const orm = app.get(MikroORM);
    await orm.em.execute("create role authenticated nologin");
    await orm.em.execute("create role anonymous nologin");
    await orm.schema.create();
    const em = orm.em.fork();
    const files = app.get(FileLifecycleService);
    const moduleRef = app.get(ModuleRef);
    const purge = () =>
      RequestContext.run(() => files.purgeDeletedFiles(), {
        type: "queue",
        moduleRef,
      });

    expect(getResourceOwnerType(UserFile)).toBe(User);
    expect(getResourceOwnerType(WorkspaceFile)).toBe(Workspace);
    expect(getResourceOwnerType(File)).toBeUndefined();

    expect(() => createFileSchema({ user: false, workspace: false })).toThrow(
      "requires at least one enabled owner",
    );
    const workspace = em.create(Workspace, { name: "Documents" });
    const user = em.create(User, {
      name: "Alice",
      email: "alice@example.test",
      emailVerified: true,
    });
    const workspaceFile = Object.assign(new WorkspaceFile(), {
      filename: "photo",
      storageKey: "photo",
      mimeType: "image/png",
      size: 10,
      status: FileStatus.READY,
      workspace: ref(workspace),
    });
    const userFile = Object.assign(new UserFile(), {
      filename: "avatar",
      storageKey: "avatar",
      mimeType: "image/png",
      size: 12,
      status: FileStatus.READY,
      user: ref(user),
    });
    const doc = new Document();
    doc.workspace = ref(workspace);
    const note = new PersonalNote();
    note.user = ref(user);

    expect(userFile.kind).toBe("user");
    expect(workspaceFile.kind).toBe("workspace");
    em.persist([workspace, user, workspaceFile, userFile, doc, note]);
    await em.flush();
    em.create(DocumentFile, { workspace, document: doc, file: workspaceFile });
    em.create(PersonalNoteFile, { user, note, file: userFile });
    em.create(ProfileFile, { user, file: userFile });
    await em.flush();
    em.clear();

    const all = await em.find(File, {});
    expect(all).toHaveLength(2);
    for (const file of all) {
      const kind = file.id === userFile.id ? "user" : "workspace";
      expect(file.kind).toBe(kind);
      expect(file.toObject()).toHaveProperty("kind", kind);
    }
    expect(all.find((file) => file.id === userFile.id)).toBeInstanceOf(
      UserFile,
    );
    expect(all.find((file) => file.id === workspaceFile.id)).toBeInstanceOf(
      WorkspaceFile,
    );
    expect(await em.fork().findOne(UserFile, workspaceFile.id)).toBeNull();
    expect(await em.fork().findOne(WorkspaceFile, userFile.id)).toBeNull();

    const docUsage = await em.findOneOrFail(DocumentFile, {
      document: { id: doc.id },
    });
    expect(docUsage.file.id).toBe(workspaceFile.id);
    expect(docUsage.workspace?.id).toBe(workspace.id);

    const noteUsage = await em.findOneOrFail(PersonalNoteFile, {
      note: { id: note.id },
    });
    expect(noteUsage.file.id).toBe(userFile.id);
    expect(noteUsage.user?.id).toBe(user.id);

    const remove = vi
      .spyOn(app.get(FileStorageService), "deleteObject")
      .mockResolvedValue(undefined);

    // Active user and workspace files each have one null owner column and must NOT be purged!
    await purge();
    expect(remove).not.toHaveBeenCalled();

    // Deleting User sets user_id = NULL on userFile and cascades its links, then retention reaps S3 + DB row.
    await em.nativeDelete(User, { id: user.id });
    const orphan = await em
      .fork()
      .findOneOrFail(File, userFile.id, { filters: false });
    expect(orphan).toBeInstanceOf(UserFile);
    expect(orphan.user).toBeNull();
    expect(await em.count(File, { id: userFile.id })).toBe(0);
    expect(await em.count(UserFile, { id: userFile.id })).toBe(0);
    await purge();
    expect(remove).toHaveBeenCalledExactlyOnceWith("avatar");
    expect(await em.count(File, { id: workspaceFile.id })).toBe(1);

    remove.mockClear();
    await em.nativeUpdate(
      File,
      { id: workspaceFile.id },
      { status: FileStatus.DELETING },
    );
    await purge();
    expect(remove).toHaveBeenCalledExactlyOnceWith("photo");
    expect(await em.count(File, {}, { filters: false })).toBe(0);
  } finally {
    await app.close();
  }
});

it("uses discovered owner, file and reference mappings for foreign keys, usage and cross-scope RLS policies", async () => {
  @Entity({ schema: "content" })
  class MeetingNote extends mixinWorkspace(BaseEntity) {}

  @Entity({ schema: "content" })
  class UserDraft extends mixinUser(BaseEntity) {}

  @Entity({ schema: "content" })
  class MeetingAsset extends mixinWorkspaceFile(BaseEntity) {
    @WorkspaceManyToOne(() => MeetingNote, { deleteRule: "cascade" })
    note!: Ref<MeetingNote>;
  }
  @Entity({ schema: "content" })
  class DraftAsset extends mixinUserFile(BaseEntity) {
    @UserManyToOne(() => UserDraft, { deleteRule: "cascade" })
    draft!: Ref<UserDraft>;
  }

  class StorageNamingStrategy extends UnderscoreNamingStrategy {
    override classToTableName(entity: string, table?: string): string {
      if (table) {
        return table;
      }
      if (
        [
          "MeetingNote",
          "UserDraft",
          "File",
          "MeetingAsset",
          "DraftAsset",
        ].includes(entity)
      ) {
        return `Mapped${entity}`;
      }
      return super.classToTableName(entity);
    }

    override propertyToColumnName(property: string, object?: boolean): string {
      return ["ownerId", "ownerType", "status", "kind"].includes(property)
        ? `Mapped${property}`
        : super.propertyToColumnName(property, object);
    }

    override joinKeyColumnName(
      entity: string,
      key: string,
      composite?: boolean,
      table?: string,
    ): string {
      if (entity === "file") {
        return "AssetKey";
      }
      return super.joinKeyColumnName(entity, key, composite, table);
    }
  }

  const app = await initApp(
    Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [MeetingNote, UserDraft],
          namingStrategy: StorageNamingStrategy,
        }),
        FileModule.forRoot({ s3: { bucket: "test" } }),
        FileModule.forFeature([MeetingAsset, DraftAsset]),
      ],
    }),
  );
  try {
    const orm = app.get(MikroORM);
    const em = orm.em.fork();
    await em.execute("create role authenticated nologin");
    await em.execute("create role anonymous nologin");
    await orm.schema.create();
    const workspace = em.create(Workspace, { name: "Notes" });
    const otherWorkspace = em.create(Workspace, { name: "Other" });
    const user = em.create(User, {
      name: "Bob",
      email: "bob@example.test",
      emailVerified: true,
    });
    const note = em.create(MeetingNote, { workspace });
    const other = em.create(MeetingNote, { workspace: otherWorkspace });
    const draft = em.create(UserDraft, { user });
    const file = em.create(WorkspaceFile, {
      workspace,
      filename: "notes",
      storageKey: "notes",
      mimeType: "text/plain",
      size: 10,
      status: FileStatus.READY,
    });
    const personalFile = em.create(UserFile, {
      user,
      filename: "Private Draft notes.txt",
      storageKey: "draft",
      mimeType: "text/plain",
      size: 8,
      status: FileStatus.READY,
    });
    await em.flush();

    // Reject assigning both user and workspace on insert, and reject owner mutation on update.
    await expect(
      em.execute(
        'insert into "MappedFile" ("Mappedkind", "id", "filename", "user_id", "workspace_id") values (?, ?, \'both\', ?, ?)',
        [
          "workspace",
          "019b7cd3-9dad-71d1-80b4-00c04fd430ff",
          user.id,
          workspace.id,
        ],
      ),
    ).rejects.toThrow(/file_owner_check/);
    await expect(
      em.execute('update "MappedFile" set "Mappedkind" = ? where "id" = ?', [
        "user",
        file.id,
      ]),
    ).rejects.toThrow("File owner cannot be changed");
    await expect(
      em.execute(
        'insert into "MappedFile" ("Mappedkind", "id", "filename", "workspace_id") values (?, ?, ?, ?)',
        [
          "user",
          "019b7cd3-9dad-71d1-80b4-00c04fd430ff",
          "wrong scope",
          workspace.id,
        ],
      ),
    ).rejects.toThrow(/file_owner_check/);
    await expect(
      em.execute('update "MappedFile" set "user_id" = ? where "id" = ?', [
        user.id,
        file.id,
      ]),
    ).rejects.toThrow("File owner cannot be changed");

    await em.execute("grant usage on schema content to authenticated");
    await em.execute(
      "grant select, insert, update on all tables in schema public, content to authenticated",
    );

    /**
     * Attaches a file reference under an authenticated RLS session.
     * @param owner - Resource owning the file reference.
     * @param targetFile - Ready file to reference.
     * @param overrideScope - Optional scope override for RLS rejection checks.
     * @param overrideScope.workspace - Workspace scope override.
     * @param overrideScope.user - User scope override.
     */
    async function attach(
      owner: MeetingNote | UserDraft,
      targetFile: File,
      overrideScope?: { workspace?: Workspace; user?: User },
    ) {
      await em.transactional(async (tx) => {
        await tx.execute("set local role authenticated");
        await tx.execute(
          "select set_config('app.auth.workspace.id', ?, true)",
          [workspace.id],
        );
        await tx.execute("select set_config('app.auth.user.id', ?, true)", [
          user.id,
        ]);
        if (owner instanceof MeetingNote) {
          tx.create(
            MeetingAsset,
            {
              note: owner.id,
              workspace: overrideScope?.workspace ?? owner.workspace,
              file: targetFile.id,
            },
            { partial: true },
          );
        } else {
          tx.create(
            DraftAsset,
            {
              draft: owner.id,
              user: overrideScope?.user ?? owner.user,
              file: targetFile.id,
            },
            { partial: true },
          );
        }
      });
    }
    await attach(note, file);
    await attach(draft, personalFile);

    // Cross-workspace and cross-scope (workspace entity -> user file or user entity -> workspace file) references fail the composite foreign keys.
    await expect(attach(other, file, { workspace })).rejects.toMatchObject({
      code: "23503",
    });
    await expect(attach(note, personalFile)).rejects.toMatchObject({
      code: "23503",
    });
    await expect(attach(draft, file)).rejects.toMatchObject({ code: "23503" });

    const requestEm = em.fork({
      useContext: true,
      session: {
        role: "authenticated",
        variables: {
          "app.auth.workspace.id": workspace.id,
          "app.auth.user.id": user.id,
        },
      },
    });
    const workspaceFiles = app.get(WorkspaceFileService);
    const userFiles = app.get(UserFileService);
    const fileRepository = app.get(FileRepository);
    const moduleRef = app.get(ModuleRef);

    await RequestContext.run(
      async () => {
        RequestContext.set(EntityManager, requestEm);
        RequestContext.set(User, user);
        RequestContext.set(
          AuthAbility,
          new AuthAbility([
            {
              action: "read",
              subject: [WorkspaceFile, UserFile, MeetingNote, UserDraft],
            },
          ]),
        );
        const args = { first: 5, query: "used:true" };
        const used = await workspaceFiles.listWorkspaceFiles(args);
        expect(used.edges.map(({ node }) => node.id)).toEqual([file.id]);
        expect(used.edges[0].node.used).toBeUndefined();
        expect(
          await workspaceFiles.isWorkspaceFileUsed(used.edges[0].node),
        ).toBe(true);
        expect(await userFiles.isUserFileUsed(personalFile)).toBe(true);
        const personalMatches = await workspaceFiles.listWorkspaceFiles({
          first: 5,
          query: "draft used:true",
        });
        expect(personalMatches.edges).toEqual([]);
        const unused = await workspaceFiles.listWorkspaceFiles({
          first: 5,
          filter: { used: false },
        });
        expect(unused.edges).toEqual([]);
        expect(
          (
            await workspaceFiles.listWorkspaceFiles(args, {
              workspace: workspace.id,
              createdBy: null,
            })
          ).edges.map(({ node }) => node.id),
        ).toEqual([file.id]);
        expect(
          (
            await userFiles.listUserFiles(
              { first: 5, query: "draft used:true" },
              {
                user: user.id,
                filename: personalFile.filename,
              },
            )
          ).edges.map(({ node }) => node.id),
        ).toEqual([personalFile.id]);
      },
      { type: "test", moduleRef },
    );

    const loadUsed = (id: string) =>
      RequestContext.run(
        () => {
          RequestContext.set(EntityManager, em.fork({ useContext: true }));
          return fileRepository.loadUsed(id);
        },
        { type: "test", moduleRef },
      );
    expect(await loadUsed(file.id)).toBe(true);
    expect(await loadUsed(personalFile.id)).toBe(true);

    const deleting = em.fork();
    await deleting.remove(deleting.getReference(MeetingNote, note.id)).flush();
    expect(await em.count(DraftAsset)).toBe(1);
    await em.nativeDelete(UserDraft, draft.id);
    expect(await em.count(DraftAsset)).toBe(0);
    expect(await loadUsed(file.id)).toBe(false);
    expect(await loadUsed(personalFile.id)).toBe(false);
  } finally {
    await app.close();
  }
});

it("supports user-only schema mapping without registering Workspace or WorkspaceMember tables", async () => {
  @Entity()
  class UserBookmark extends mixinUser(BaseEntity) {}

  @Entity()
  class BookmarkFile extends mixinUserFile(BaseEntity) {
    @UserManyToOne(() => UserBookmark, { deleteRule: "cascade" })
    bookmark!: Ref<UserBookmark>;
  }
  const app = await initApp(
    Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [UserBookmark],
        }),
        FileModule.forRoot({ s3: { bucket: "test" } }),
        FileModule.forFeature([BookmarkFile]),
      ],
    }),
  );
  try {
    const orm = app.get(MikroORM);
    expect(orm.getMetadata().has(Workspace)).toBe(false);
    await orm.em.execute("create role authenticated nologin");
    await orm.em.execute("create role anonymous nologin");
    await orm.schema.create();
    const em = orm.em.fork();
    const user = em.create(User, {
      name: "Solo",
      email: "solo@example.test",
      emailVerified: true,
    });
    const file = em.create(UserFile, {
      user,
      filename: "bookmark.png",
      storageKey: "files/bookmark.png",
      mimeType: "image/png",
      size: 10,
      status: FileStatus.READY,
    });
    const bookmark = em.create(UserBookmark, { user });
    await em.persist([user, file, bookmark]).flush();
    const link = em.create(BookmarkFile, { user, bookmark, file });
    await em.flush();

    const fileRepository = app.get(FileRepository);
    const lifecycle = app.get(FileLifecycleService);
    const moduleRef = app.get(ModuleRef);
    const loadUsed = (id: string) =>
      RequestContext.run(
        () => {
          RequestContext.set(EntityManager, em.fork({ useContext: true }));
          return fileRepository.loadUsed(id);
        },
        { type: "test", moduleRef },
      );

    expect(await loadUsed(file.id)).toBe(true);
    em.remove(link);
    await em.flush();
    expect(await loadUsed(file.id)).toBe(false);

    await RequestContext.run(
      async () => {
        await lifecycle.reconcileImports();
        await lifecycle.processImport(file.id, true);
        await lifecycle.purgeDeletedFiles();
      },
      { type: "queue", moduleRef },
    );
  } finally {
    await app.close();
  }

  const unmappedApp = await initApp(
    Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [UserBookmark],
        }),
        FileModule.forRoot({ s3: { bucket: "test" } }),
      ],
    }),
  );
  try {
    const lifecycle = unmappedApp.get(FileLifecycleService);
    await RequestContext.run(
      async () => {
        await lifecycle.reconcileImports();
        await lifecycle.processImport(
          "019b7cd3-9dad-71d1-80b4-00c04fd430c8",
          true,
        );
        await lifecycle.purgeDeletedFiles();
      },
      { type: "queue", moduleRef: unmappedApp.get(ModuleRef) },
    );
  } finally {
    await unmappedApp.close();
  }
});

it("classifies user owners with nullable workspace relations consistently across mapping and RLS", async () => {
  @Entity()
  class UserNoteWithOptionalWorkspace extends mixinUser(BaseEntity) {
    @ManyToOne(() => Workspace, { ref: true, nullable: true })
    workspace: Ref<Workspace> | null = null;
  }

  @Entity()
  class NoteFile extends mixinUserFile(BaseEntity) {
    @UserManyToOne(() => UserNoteWithOptionalWorkspace, {
      deleteRule: "cascade",
    })
    note!: Ref<UserNoteWithOptionalWorkspace>;
  }
  const app = await initApp(
    Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [UserNoteWithOptionalWorkspace],
        }),
        FileModule.forRoot({ s3: { bucket: "test" } }),
        FileModule.forFeature([NoteFile]),
        WorkspaceFileModule,
      ],
    }),
  );
  try {
    const orm = app.get(MikroORM);
    await orm.em.execute("create role authenticated nologin");
    await orm.em.execute("create role anonymous nologin");
    await orm.schema.create();
    await orm.em.execute(
      "grant select, insert, update, delete on all tables in schema public to authenticated",
    );
    const em = orm.em.fork();
    const user = em.create(User, {
      name: "Dual Owner",
      email: "dual@example.test",
      emailVerified: true,
    });
    const userFile = em.create(UserFile, {
      user,
      filename: "personal.png",
      storageKey: "files/personal.png",
      mimeType: "image/png",
      size: 10,
      status: FileStatus.READY,
    });
    const note = em.create(UserNoteWithOptionalWorkspace, {
      user,
      workspace: null,
    });
    await em.persist([user, userFile, note]).flush();

    await em
      .fork({
        session: {
          role: "authenticated",
          variables: { "app.auth.user.id": user.id },
        },
      })
      .transactional(async (tx) => {
        tx.create(NoteFile, { user, note, file: userFile });
      });
    const used = await RequestContext.run(
      () => {
        RequestContext.set(EntityManager, em.fork({ useContext: true }));
        return app.get(FileRepository).loadUsed(userFile.id);
      },
      { type: "test", moduleRef: app.get(ModuleRef) },
    );
    expect(used).toBe(true);
  } finally {
    await app.close();
  }
});

it("keeps the permanent key when promotion fails and rejects unstaged inputs inside an owner transaction", async () => {
  const app = await initApp(
    Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [],
        }),
        FileModule.forRoot({ s3: { bucket: "test" } }),
        WorkspaceFileModule,
      ],
    }),
  );
  try {
    const orm = app.get(MikroORM);
    await orm.em.execute("create role authenticated nologin");
    await orm.em.execute("create role anonymous nologin");
    await orm.schema.create();
    const em = orm.em.fork();
    const files = app.get(FileLifecycleService);
    const storage = app.get(FileStorageService);
    const workspace = em.create(Workspace, { name: "Uploads" });
    await em.flush();
    await RequestContext.run(
      async () => {
        const file = em.create(
          WorkspaceFile,
          {},
          { partial: true, persist: false },
        );
        await expect(
          files.createReadyFile(em, file, {
            data: "bytes",
            options: { contentType: "text/plain" },
          }),
        ).rejects.toThrow(
          "Exactly one user or workspace owner is required to create a file",
        );
        file.workspace = ref(workspace);
        await em.transactional(async (tx) => {
          await expect(
            files.createReadyFile(tx, file, {
              data: Readable.from(["bytes"]),
              options: { contentType: "text/plain" },
            }),
          ).rejects.toThrow("before opening a database transaction");
        });
        const destination =
          "files/2026/12/02/019b7cd3-9dad-71d1-80b4-00c04fd430c8.txt";
        vi.spyOn(storage, "prepareUpload").mockResolvedValueOnce({
          id: "019b7cd3-9dad-71d1-80b4-00c04fd430c8",
          key: destination,
          size: 5,
          contentType: "text/plain",
          copy: () => Promise.reject(new Error("S3 copy failed")),
        });
        await expect(
          files.createReadyFile(em, file, {
            data: "bytes",
            options: { contentType: "text/plain" },
          }),
        ).rejects.toThrow("S3 copy failed");
        expect(await em.count(File)).toBe(0);
        const pending = await em.findOneOrFail(
          File,
          { storageKey: destination },
          { filters: false },
        );
        expect(pending.status).toBe(FileStatus.PENDING);
      },
      { type: "queue", moduleRef: app.get(ModuleRef) },
    );
  } finally {
    await app.close();
  }
});
