import { Readable } from "node:stream";

import {
  type Opt,
  type Ref,
  ref,
  t,
  UnderscoreNamingStrategy,
} from "@mikro-orm/core";
import { Entity, ManyToOne, Property } from "@mikro-orm/decorators/legacy";
import { MikroORM, PgliteDriver } from "@mikro-orm/pglite";
import {
  AuthAbility,
  AuthContext,
  mixinWorkspace,
  User,
  Workspace,
} from "@nest-boot/auth";
import { BaseEntity, DatabaseModule } from "@nest-boot/database";
import { RequestContext } from "@nest-boot/request-context";
import { Test } from "@nestjs/testing";

import {
  BaseFile,
  BaseFileReference,
  createFileMapping,
  File,
  FileModule,
  FileReference,
  FileService,
  FileStatus,
  FileStorageService,
  ManagedFileService,
} from "../../src/index.js";
import {
  DELETE_FILE_OBJECT,
  PREPARE_FILE_UPLOAD,
} from "../../src/storage.constants.js";

@Entity()
class Document extends mixinWorkspace(BaseEntity) {}

@Entity()
class Asset extends BaseFile {
  @Property({ type: t.string })
  category: Opt<string> = "media";
}

@Entity()
class AssetUsage extends BaseFileReference {
  @Property({ type: t.text, fieldName: "ResourceKind" })
  declare ownerType: string;

  @Property({ type: t.uuid, fieldName: "ResourceKey" })
  declare ownerId: string;

  @ManyToOne(() => BaseFile, { ref: true, fieldName: "AssetKey" })
  declare file: Ref<BaseFile>;

  @Property({ type: t.string })
  source: Opt<string> = "document";
}

it.each([
  {
    entities: { File: BaseFile, FileReference: BaseFileReference },
    label: "unscoped base entities",
  },
  { entities: { File: Asset }, label: "custom file" },
  { entities: { FileReference: AssetUsage }, label: "custom reference" },
  {
    entities: { File: Asset, FileReference: AssetUsage },
    label: "both custom",
  },
])(
  "persists files and cascades references without AuthModule ($label)",
  async ({ entities }) => {
    const File = entities.File ?? BaseFile;
    const FileReference = entities.FileReference ?? BaseFileReference;
    const app = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [Document],
        }),
        FileModule.forRootAsync({
          useFactory: () => ({
            bucket: "test",
            entities,
          }),
        }),
        FileModule.forFeature([Document]),
      ],
    }).compile();
    try {
      const orm = app.get(MikroORM);
      await orm.em.execute("create role authenticated nologin");
      await orm.em.execute("create role anonymous nologin");
      await orm.schema.create();
      const em = orm.em.fork();
      const files = app.get(ManagedFileService);
      const file = Object.assign(new File(), {
        filename: "photo",
        storageKey: "photo",
        mimeType: "image/png",
        size: 10,
        status: FileStatus.READY,
      });
      const owner = new Document();
      const workspace = em.create(Workspace, { name: "Documents" });
      owner.workspace = ref(workspace);
      em.persist([workspace, file, owner]);
      await files.replaceReferences(em, owner, [file.id]);
      await em.flush();
      em.clear();
      const usage = await em.findOneOrFail(FileReference, {
        ownerId: owner.id,
      });
      expect(usage.file.id).toBe(file.id);
      if (entities.File === Asset) {
        expect(await em.findOneOrFail(Asset, file.id)).toHaveProperty(
          "category",
          "media",
        );
      }
      if (entities.FileReference === AssetUsage) {
        expect(usage).toHaveProperty("source", "document");
        expect(orm.getMetadata(AssetUsage).properties.file.fieldNames).toEqual([
          "AssetKey",
        ]);
      }
      const remove = vi
        .spyOn(app.get(FileStorageService), DELETE_FILE_OBJECT)
        .mockResolvedValue(undefined);
      await files.purgeDeletedFiles(em);
      expect(remove).not.toHaveBeenCalled();
      await em.nativeUpdate(
        File,
        { id: file.id },
        { status: FileStatus.DELETING },
      );
      await files.purgeDeletedFiles(em);
      expect(remove).toHaveBeenCalledWith("photo");
      expect(await em.count(FileReference)).toBe(0);
      expect(await em.count(File, {}, { filters: false })).toBe(0);
    } finally {
      await app.close();
    }
  },
);

it("uses discovered owner, file and reference mappings for foreign keys, usage and workspace policies", async () => {
  @Entity({ schema: "content" })
  class MeetingNote extends mixinWorkspace(BaseEntity) {}

  @Entity()
  class AssetReference extends FileReference {}

  class StorageNamingStrategy extends UnderscoreNamingStrategy {
    override classToTableName(entity: string, table?: string): string {
      if (table) {
        return table;
      }
      if (["MeetingNote", "File", "FileReference"].includes(entity)) {
        return `Mapped${entity}`;
      }
      return super.classToTableName(entity);
    }

    override propertyToColumnName(property: string, object?: boolean): string {
      return ["ownerId", "ownerType", "status"].includes(property)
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

  const mapping = createFileMapping([MeetingNote], {
    FileReference: AssetReference,
  });
  const orm = await MikroORM.init({
    dbName: "memory://",
    ...mapping,
    entities: [...mapping.entities, MeetingNote],
    namingStrategy: StorageNamingStrategy,
  });
  try {
    const em = orm.em.fork();
    await em.execute("create role authenticated nologin");
    await em.execute("create role anonymous nologin");
    await orm.schema.create();
    const workspace = em.create(Workspace, { name: "Notes" });
    const otherWorkspace = em.create(Workspace, { name: "Other" });
    const note = em.create(MeetingNote, { workspace });
    const other = em.create(MeetingNote, { workspace: otherWorkspace });
    const file = em.create(File, {
      workspace,
      filename: "notes",
      storageKey: "notes",
      mimeType: "text/plain",
      size: 10,
      status: FileStatus.READY,
    });
    await em.flush();

    await em.execute("grant usage on schema content to authenticated");
    await em.execute(
      "grant select, insert, update on all tables in schema public, content to authenticated",
    );
    /** @param owner - Resource to reference while acting in the first workspace. */
    async function attach(owner: MeetingNote) {
      await em.transactional(async (tx) => {
        await tx.execute("set local role authenticated");
        await tx.execute(
          "select set_config('app.auth.workspace.id', ?, true)",
          [workspace.id],
        );
        const usage = new AssetReference();
        usage.setOwner(owner);
        usage.workspace = ref(workspace);
        usage.file = ref(file);
        tx.persist(usage);
      });
    }
    await attach(note);
    expect(
      (await em.findOneOrFail(File, file.id, { refresh: true })).isUsed,
    ).toBe(true);
    await expect(attach(other)).rejects.toThrow(/row-level security/i);
    await em.nativeDelete(MeetingNote, note.id);
    expect(await em.count(AssetReference)).toBe(0);
    expect(
      (await em.findOneOrFail(File, file.id, { refresh: true })).isUsed,
    ).toBe(false);
  } finally {
    await orm.close();
  }
});

it("keeps the permanent key when promotion fails and rejects unstaged inputs inside an owner transaction", async () => {
  const app = await Test.createTestingModule({
    imports: [
      DatabaseModule.forRoot({
        driver: PgliteDriver,
        dbName: "memory://",
        entities: [],
      }),
      FileModule.forRoot({
        bucket: "test",
        entities: { File: BaseFile, FileReference: BaseFileReference },
      }),
    ],
  }).compile();
  try {
    const orm = app.get(MikroORM);
    await orm.schema.create();
    const em = orm.em.fork();
    const files = app.get(ManagedFileService);
    const storage = app.get(FileStorageService);
    await em.transactional(async (tx) => {
      await expect(
        files.uploadFile(tx, new BaseFile(), Readable.from(["bytes"]), {
          contentType: "text/plain",
        }),
      ).rejects.toThrow("before opening a database transaction");
    });
    const destination =
      "files/2026/12/02/019b7cd3-9dad-71d1-80b4-00c04fd430c8.txt";
    vi.spyOn(storage, PREPARE_FILE_UPLOAD).mockResolvedValueOnce({
      key: destination,
      size: 5,
      contentType: "text/plain",
      copy: () => Promise.reject(new Error("S3 copy failed")),
    });
    await expect(
      files.uploadFile(em, new BaseFile(), "bytes", {
        contentType: "text/plain",
      }),
    ).rejects.toThrow("S3 copy failed");
    expect(await em.count(BaseFile)).toBe(0);
    const pending = await em.findOneOrFail(
      BaseFile,
      { storageKey: destination },
      { filters: false },
    );
    expect(pending.status).toBe(FileStatus.PENDING);
  } finally {
    await app.close();
  }
});

it("checks conditional create permissions against the inspected file before reserving or copying it", async () => {
  const mapping = createFileMapping();
  const orm = await MikroORM.init({ dbName: "memory://", ...mapping });
  try {
    const em = orm.em.fork();
    await em.execute("create role authenticated nologin");
    await em.execute("create role anonymous nologin");
    await orm.schema.create();
    const workspace = em.create(Workspace, { name: "Documents" });
    await em.flush();
    const storage = new FileStorageService({ bucket: "test" });
    const managed = new ManagedFileService(storage, { File, FileReference });
    const service = new FileService(
      em,
      new AuthContext(em, {}),
      storage,
      managed,
    );
    const copy = vi.fn(() => Promise.resolve());
    const upload = {
      key: "files/2026/12/01/019b7cd3-9dad-71d1-80b4-00c04fd430c8.txt",
      size: 5,
      contentType: "text/plain",
      copy,
    };
    vi.spyOn(storage, PREPARE_FILE_UPLOAD)
      .mockResolvedValueOnce(upload)
      .mockResolvedValueOnce(upload);
    await RequestContext.run(new RequestContext({ type: "test" }), async () => {
      RequestContext.set(User, new User());
      RequestContext.set(
        AuthAbility,
        new AuthAbility([
          {
            action: "create",
            subject: File,
            conditions: { mimeType: "image/png" },
          },
        ]),
      );
      const input = { originalSource: "https://example.com/notes.txt" };
      await expect(service.create(workspace, input)).rejects.toThrow(
        "not allowed",
      );
      expect(copy).not.toHaveBeenCalled();
      expect(await em.count(File, {}, { filters: false })).toBe(0);
      RequestContext.set(
        AuthAbility,
        new AuthAbility([
          {
            action: "create",
            subject: File,
            conditions: { mimeType: "text/plain", status: FileStatus.READY },
          },
        ]),
      );
      expect((await service.create(workspace, input)).status).toBe(
        FileStatus.READY,
      );
      expect(copy).toHaveBeenCalledOnce();
    });
  } finally {
    await orm.close();
  }
});
