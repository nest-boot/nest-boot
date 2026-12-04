import { MikroORM } from "@mikro-orm/pglite";
import { AuthAbility, AuthContext, User, Workspace } from "@nest-boot/auth";
import { RequestContext } from "@nest-boot/request-context";

import {
  createFileMapping,
  File,
  FileService,
  FileStatus,
} from "../../src/index.js";
import { FileQueue } from "../../src/queues/file.queue.js";
import { FileRetentionScheduler } from "../../src/schedulers/file-retention.scheduler.js";
import { FileLifecycleService } from "../../src/services/file-lifecycle.service.js";
import { FileLinkService } from "../../src/services/file-link.service.js";
import { FileStorageService } from "../../src/services/file-storage.service.js";
import { FileResolver } from "../../src/workspace/resolvers/file.resolver.js";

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
    const storage = new FileStorageService({ s3: { bucket: "test" } });

    const queue = Object.create(FileQueue.prototype) as FileQueue;
    vi.spyOn(queue, "enqueue").mockResolvedValue(undefined as never);
    const imports = new FileLifecycleService(storage, queue);
    await em.execute(
      "grant select, insert, update on all tables in schema public to authenticated",
    );
    const requestEm = em.fork({
      session: {
        role: "authenticated",
        variables: { "app.auth.workspace.id": workspace.id },
      },
    });
    const authContext = new AuthContext(requestEm, {});
    const authWorkspace = vi.spyOn(authContext, "authWorkspace", "get");
    const service = new FileService(
      new FileLinkService(storage, { sign: vi.fn(), verify: vi.fn() }),
      imports,
      storage,
      requestEm,
      authContext,
    );
    const copy = vi.fn(() => Promise.resolve());
    const upload = {
      id: "019b7cd3-9dad-71d1-80b4-00c04fd430c8",
      key: "files/2026/12/01/019b7cd3-9dad-71d1-80b4-00c04fd430c8.txt",
      size: 5,
      contentType: "text/plain",
      copy,
    };
    const prepare = vi
      .spyOn(storage, "prepareUpload")
      .mockResolvedValue(upload);
    await RequestContext.run(
      async () => {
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
        await expect(service.importFile(input)).rejects.toThrow(
          "An authenticated workspace is required",
        );
        authWorkspace.mockReturnValue(workspace);

        await expect(service.importFile(input)).rejects.toThrow("not allowed");
        await expect(
          service.importFile(input, { background: true }),
        ).rejects.toThrow("not allowed");
        expect(queue.enqueue).not.toHaveBeenCalled();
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
        const inlineId = new File().id;
        const inlineKey = `files/2026/12/01/${inlineId}.txt`;
        prepare.mockResolvedValueOnce({
          ...upload,
          id: inlineId,
          key: inlineKey,
        });
        await expect(service.importFile(input)).resolves.toMatchObject({
          status: FileStatus.READY,
          storageKey: inlineKey,
          workspace: { id: workspace.id },
        });
        expect(copy).toHaveBeenCalledOnce();
        expect(queue.enqueue).not.toHaveBeenCalled();
        copy.mockClear();
        const file = await service.importFile(input, {
          background: true,
        });
        expect(file.status).toBe(FileStatus.PENDING);
        expect(copy).not.toHaveBeenCalled();
        expect(queue.enqueue).toHaveBeenCalledWith(file.id);
        await imports.processImport(em.fork(), file.id, true);
        expect((await em.fork().findOneOrFail(File, file.id)).status).toBe(
          FileStatus.READY,
        );
        expect(copy).toHaveBeenCalledOnce();
      },
      { type: "test" },
    );
  } finally {
    await orm.close();
  }
});

it("isolates file queries, edits and signed links across workspaces until retention deletes the object", async () => {
  const orm = await MikroORM.init({
    dbName: "memory://",
    ...createFileMapping(),
  });
  try {
    const em = orm.em.fork();
    await em.execute("create role authenticated nologin");
    await em.execute("create role anonymous nologin");
    await orm.schema.create();
    const workspace = em.create(Workspace, { name: "Images" });
    const other = em.create(Workspace, { name: "Notes" });
    const file = em.create(File, {
      workspace,
      filename: "image.png",
      storageKey: "files/image.png",
      size: 10,
      mimeType: "image/png",
      status: FileStatus.READY,
    });
    await em.flush();
    const storage = new FileStorageService({ s3: { bucket: "test" } });
    const links = new FileLinkService(storage, {
      sign: vi.fn(),
      verify: vi.fn(),
    });
    const sign = vi
      .spyOn(links, "createFileDownloadUrl")
      .mockResolvedValue("/signed");
    const remove = vi.spyOn(storage, "deleteObject").mockResolvedValue();
    const queue = Object.create(FileQueue.prototype) as FileQueue;
    vi.spyOn(queue, "enqueue").mockResolvedValue(undefined as never);
    const imports = new FileLifecycleService(storage, queue);
    await em.execute(
      "grant select, insert, update on all tables in schema public to authenticated",
    );
    const requestEm = em.fork();
    const selectWorkspace = (id: string) => {
      requestEm.setSessionContext({
        role: "authenticated",
        variables: { "app.auth.workspace.id": id },
      });
    };
    const files = new FileService(
      links,
      imports,
      storage,
      requestEm,
      new AuthContext(requestEm, {}),
    );
    const resolver = new FileResolver(files);
    await RequestContext.run(
      async () => {
        const user = new User();
        RequestContext.set(User, user);
        const manageFiles = new AuthAbility([
          { action: "manage", subject: File },
        ]);
        RequestContext.set(AuthAbility, manageFiles);
        const args = { first: 5, used: false };
        // A caller with an ability must never read through the privileged base connection.
        await expect(files.getFile(file)).rejects.toThrow("Unauthorized");
        selectWorkspace("");
        expect((await resolver.files(args)).edges).toEqual([]);
        expect(await files.getFile(file)).toBeNull();
        selectWorkspace(workspace.id);
        expect(
          (await resolver.files(args)).edges.map(({ node }) => node.id),
        ).toEqual([file.id]);
        expect((await files.getFile(file))?.id).toBe(file.id);
        selectWorkspace(other.id);
        expect((await resolver.files(args)).edges).toEqual([]);
        expect(
          (await files.listFiles(args, { workspace: workspace.id })).edges,
        ).toEqual([]);
        expect(await resolver.url(file)).toBeNull();
        expect(sign).not.toHaveBeenCalled();
        expect(await files.getFile(file.id)).toBeNull();
        expect(await files.getFile(file)).toBeNull();
        for (const target of [file.id, file]) {
          await expect(
            files.updateFile(target, { filename: "new.png" }),
          ).rejects.toThrow("File not found");
          await expect(files.deleteFile(target)).rejects.toThrow(
            "File not found",
          );
        }
        selectWorkspace(workspace.id);
        const detached = await em.fork().findOneOrFail(File, file.id);
        detached.filename = "permitted.png";
        detached.storageKey = "wrong-key";
        RequestContext.set(
          AuthAbility,
          new AuthAbility([
            {
              action: "manage",
              subject: File,
              conditions: { filename: detached.filename },
            },
          ]),
        );
        await expect(
          files.updateFile(detached, { alt: "hidden" }),
        ).rejects.toThrow("not allowed");
        await expect(files.deleteFile(detached)).rejects.toThrow("not allowed");
        RequestContext.set(AuthAbility, manageFiles);
        expect((await files.getFile(file))?.id).toBe(file.id);
        expect((await resolver.file(file.id))?.id).toBe(file.id);
        const edits = {
          filename: "new.png",
          alt: "Preview",
          storageKey: "other.png",
          workspace: other,
          status: FileStatus.DELETING,
          size: 0,
        };
        await files.updateFile(file, edits);
        const updated = await em.fork().findOneOrFail(File, file.id);
        expect(updated).toMatchObject({
          filename: "new.png",
          alt: "Preview",
          storageKey: "files/image.png",
          status: FileStatus.READY,
          size: 10,
        });
        expect(updated.workspace?.id).toBe(workspace.id);
        await resolver.updateFile(file.id, { alt: null });
        expect(await em.fork().findOneOrFail(File, file.id)).toMatchObject({
          filename: "new.png",
          alt: null,
        });
        expect(await resolver.createdBy(file, workspace, null)).toBeNull();
        expect(await resolver.lastModifiedBy(file, workspace, null)).toBeNull();
        expect(await resolver.url(detached)).toBe(`/signed#file=${file.id}`);
        expect(sign).toHaveBeenCalledWith(file.storageKey, {
          mimeType: "image/png",
          subject: `user:${user.id}`,
        });
        const where = { id: { $in: [file.id] } };
        expect(
          (await files.listFiles(args, { id: { $in: [] } })).edges,
        ).toEqual([]);
        expect(
          (await files.listFiles(args, where)).edges.map(({ node }) => node.id),
        ).toEqual([file.id]);
        expect(await files.deleteFile(file)).toBe(file.id);
        await expect(resolver.deleteFile(file.id)).rejects.toThrow(
          "File not found",
        );
        await expect(files.updateFile(file, { alt: "stale" })).rejects.toThrow(
          "File not found",
        );
        expect(await resolver.url(file)).toBeNull();
        expect(sign).toHaveBeenCalledOnce();
        expect(await resolver.file(file.id)).toBeNull();
        expect(await files.getFile(file)).toBeNull();
        expect(remove).not.toHaveBeenCalled();
        await new FileRetentionScheduler(imports, em).purgeDeletedFiles();
        expect(remove).toHaveBeenCalledExactlyOnceWith(file.storageKey);
        expect(await em.count(File, {}, { filters: false })).toBe(0);
      },
      { type: "test" },
    );
  } finally {
    await orm.close();
  }
});

it("recovers a missed dispatch, retries transient failures, and never republishes a deleted file", async () => {
  const orm = await MikroORM.init({
    dbName: "memory://",
    ...createFileMapping(),
  });
  try {
    const em = orm.em.fork();
    await em.execute("create role authenticated nologin");
    await em.execute("create role anonymous nologin");
    await orm.schema.create();
    const workspace = em.create(Workspace, { name: "Imports" });
    await em.flush();
    const storage = new FileStorageService({ s3: { bucket: "test" } });
    const queue = Object.create(FileQueue.prototype) as FileQueue;
    const enqueue = vi
      .spyOn(queue, "enqueue")
      .mockRejectedValueOnce(new Error("Redis unavailable"));
    const imports = new FileLifecycleService(storage, queue);
    const ability = new AuthAbility([{ action: "manage", subject: File }]);
    const newFile = () =>
      em.create(
        File,
        { workspace, filename: "photo.png", status: FileStatus.PENDING },
        { persist: false },
      );
    const url = "https://example.com/photo.png";
    const file = await imports.submitImport(em, newFile(), url, ability);
    expect(file.status).toBe(FileStatus.PENDING);
    const read = (id: string) =>
      em.fork().findOneOrFail(File, id, { filters: false });
    expect((await read(file.id)).originalSource).toBe(url);
    const copy = vi.fn(() => Promise.resolve());
    const upload = {
      id: file.id,
      key: "files/photo.png",
      contentType: "image/png",
      size: 24,
      copy,
    };
    const prepare = vi.spyOn(storage, "prepareUpload");
    // Advancing the clock lets the outbox scan pick up the committed but undispatched row.
    vi.spyOn(Date, "now").mockReturnValueOnce(Date.now() + 120_000);
    enqueue.mockResolvedValue({ getState: async () => "waiting" } as Awaited<
      ReturnType<FileQueue["enqueue"]>
    >);
    const scheduler = new FileRetentionScheduler(imports, em.fork());
    await scheduler.dispatchFileImports();
    expect(enqueue).toHaveBeenNthCalledWith(2, file.id);
    prepare.mockResolvedValue(upload);
    copy.mockRejectedValueOnce(new Error("S3 unavailable"));
    await expect(
      imports.processImport(em.fork(), file.id, false),
    ).rejects.toThrow("File import attempt failed");
    expect(await read(file.id)).toMatchObject({
      status: FileStatus.PROCESSING,
      storageKey: upload.key,
      originalSource: url,
    });
    await imports.processImport(em.fork(), file.id, true);
    await imports.processImport(em.fork(), file.id, true);
    expect(copy).toHaveBeenCalledTimes(2);
    expect(await read(file.id)).toMatchObject({
      status: FileStatus.READY,
      originalSource: null,
    });

    const failed = await imports.submitImport(em, newFile(), url, ability);
    prepare.mockRejectedValueOnce(new Error("Remote server unavailable"));
    await expect(
      imports.processImport(em.fork(), failed.id, true),
    ).rejects.toThrow("File import failed");
    expect(await read(failed.id)).toMatchObject({
      status: FileStatus.FAILED,
      originalSource: null,
    });
    const deleting = await imports.submitImport(em, newFile(), url, ability);
    prepare.mockImplementationOnce(async () => {
      await em
        .fork()
        .nativeUpdate(
          File,
          { id: deleting.id },
          { status: FileStatus.DELETING, originalSource: null },
          { filters: false },
        );
      return upload;
    });
    await imports.processImport(em.fork(), deleting.id, true);
    expect(copy).toHaveBeenCalledTimes(2);
    expect((await read(deleting.id)).status).toBe(FileStatus.DELETING);

    const interrupted = await imports.submitImport(em, newFile(), url, ability);
    enqueue.mockResolvedValueOnce({ getState: async () => "failed" } as Awaited<
      ReturnType<FileQueue["enqueue"]>
    >);
    vi.spyOn(Date, "now").mockReturnValueOnce(Date.now() + 120_000);
    await scheduler.dispatchFileImports();
    expect(await read(interrupted.id)).toMatchObject({
      status: FileStatus.FAILED,
      originalSource: null,
    });
  } finally {
    await orm.close();
  }
});
