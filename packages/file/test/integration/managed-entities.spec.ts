import { Readable } from "node:stream";

import { ref, UnderscoreNamingStrategy } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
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
  createFileMapping,
  File,
  FileModule,
  FileReference,
  FileService,
  FileStatus,
  replaceFileReferences,
} from "../../src/index.js";
import { FileQueue } from "../../src/queues/file.queue.js";
import { FileLifecycleService } from "../../src/services/file-lifecycle.service.js";
import { FileLinkService } from "../../src/services/file-link.service.js";
import { FileStorageService } from "../../src/services/file-storage.service.js";

@Entity()
class Document extends mixinWorkspace(BaseEntity) {}

it("registers workspace files and cascades file references", async () => {
  const app = await Test.createTestingModule({
    imports: [
      DatabaseModule.forRoot({
        driver: PgliteDriver,
        dbName: "memory://",
        entities: [Document],
      }),
      FileModule.forRootAsync({
        useFactory: () => ({ s3: { bucket: "test" } }),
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
    const files = app.get(FileLifecycleService);
    const file = Object.assign(new File(), {
      filename: "photo",
      storageKey: "photo",
      mimeType: "image/png",
      size: 10,
      status: FileStatus.READY,
    });
    const owner = new Document();
    const workspace = em.create(Workspace, { name: "Documents" });
    file.workspace = ref(workspace);
    owner.workspace = ref(workspace);
    em.persist([workspace, file, owner]);
    await replaceFileReferences(em, owner, [file.id]);
    await em.flush();
    em.clear();
    const usage = await em.findOneOrFail(FileReference, {
      ownerId: owner.id,
    });
    expect(usage.file.id).toBe(file.id);
    expect(usage.workspace.id).toBe(workspace.id);
    const remove = vi
      .spyOn(app.get(FileStorageService), "deleteObject")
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
});

it("uses discovered owner, file and reference mappings for foreign keys, usage and workspace policies", async () => {
  @Entity({ schema: "content" })
  class MeetingNote extends mixinWorkspace(BaseEntity) {}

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

  const mapping = createFileMapping([MeetingNote]);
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
        const usage = new FileReference();
        usage.setOwner(owner);
        usage.workspace = ref(workspace);
        usage.file = ref(file);
        tx.persist(usage);
      });
    }
    await attach(note);
    const storage = new FileStorageService({ s3: { bucket: "test" } });
    const requestEm = em.fork({
      session: {
        role: "authenticated",
        variables: { "app.auth.workspace.id": workspace.id },
      },
    });
    const files = new FileService(
      new FileLinkService(storage, { sign: vi.fn(), verify: vi.fn() }),
      new FileLifecycleService(
        storage,
        Object.create(FileQueue.prototype) as FileQueue,
      ),
      storage,
      requestEm,
      new AuthContext(requestEm, {}),
    );
    await RequestContext.run(
      async () => {
        RequestContext.set(User, new User());
        RequestContext.set(
          AuthAbility,
          new AuthAbility([{ action: "read", subject: [File, MeetingNote] }]),
        );
        const args = { first: 5, used: true };
        expect(
          (
            await files.listFiles(args, { id: file.id }, { owner: note })
          ).edges.map(({ node }) => node.id),
        ).toEqual([file.id]);
        expect(
          (await files.listFiles(args, undefined, { owner: other })).edges,
        ).toEqual([]);
      },
      { type: "test" },
    );
    expect(
      (await em.findOneOrFail(File, file.id, { refresh: true })).isUsed,
    ).toBe(true);
    await expect(attach(other)).rejects.toThrow(/row-level security/i);
    await em.nativeDelete(MeetingNote, note.id);
    expect(await em.count(FileReference)).toBe(0);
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
      FileModule.forRoot({ s3: { bucket: "test" } }),
    ],
  }).compile();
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
    const file = new File();
    await expect(
      files.createReadyFile(em, file, {
        data: "bytes",
        options: { contentType: "text/plain" },
      }),
    ).rejects.toThrow("A workspace is required to create a file");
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
  } finally {
    await app.close();
  }
});
