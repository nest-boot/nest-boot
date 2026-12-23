import { randomUUID } from "node:crypto";

import { EntityManager, ref } from "@mikro-orm/core";
import { MikroORM, PgliteDriver } from "@mikro-orm/pglite";
import { AuthAbility, User, Workspace, WorkspaceMember } from "@nest-boot/auth";
import { DatabaseModule } from "@nest-boot/database";
import { QueueManager } from "@nest-boot/queue";
import { RequestContext } from "@nest-boot/request-context";
import { ScheduleRegistry } from "@nest-boot/schedule";
import { ModuleRef } from "@nestjs/core";
import { Test } from "@nestjs/testing";

import {
  File,
  FileModule,
  FileStatus,
  WorkspaceFile,
  WorkspaceFileModule,
  WorkspaceFileResolver,
  WorkspaceFileService,
  WorkspaceFilesResolver,
} from "../../src/index.js";
import { ImportFileJob } from "../../src/jobs/import-file.job.js";
import { FileRetentionScheduler } from "../../src/schedulers/file-retention.scheduler.js";
import { FileLifecycleService } from "../../src/services/file-lifecycle.service.js";
import { FileLinkService } from "../../src/services/file-link.service.js";
import { FileStorageService } from "../../src/services/file-storage.service.js";

afterEach(() => {
  vi.restoreAllMocks();
});

/**
 * Compiles a Nest testing module with in-memory PGlite and workspace file providers.
 * @returns Initialized Nest testing module.
 */
async function createWorkspaceFilesApp() {
  const app = await Test.createTestingModule({
    imports: [
      DatabaseModule.forRoot({
        driver: PgliteDriver,
        dbName: "memory://",
        entities: [],
      }),
      FileModule.forRoot({ s3: { bucket: "test" } }),
      WorkspaceFileModule,
    ],
  })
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

it("checks conditional create permissions against the inspected file before reserving or copying it", async () => {
  const app = await createWorkspaceFilesApp();
  try {
    const orm = app.get(MikroORM);
    const em = orm.em.fork();
    await em.execute("create role authenticated nologin");
    await em.execute("create role anonymous nologin");
    await orm.schema.create();
    const workspace = em.create(Workspace, { name: "Documents" });
    await em.flush();

    const storage = app.get(FileStorageService);
    const queue = app.get(ImportFileJob);
    vi.spyOn(queue, "enqueue").mockResolvedValue(undefined as never);
    const imports = app.get(FileLifecycleService);
    const service = app.get(WorkspaceFileService);
    const moduleRef = app.get(ModuleRef);
    const jobEm = orm.em.fork({ useContext: true });

    await em.execute(
      "grant select, insert, update on all tables in schema public to authenticated",
    );
    const requestEm = em.fork({
      useContext: true,
      session: {
        role: "authenticated",
        variables: { "app.auth.workspace.id": workspace.id },
      },
    });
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
        RequestContext.set(EntityManager, requestEm);
        RequestContext.set(User, new User());
        RequestContext.set(
          AuthAbility,
          new AuthAbility([
            {
              action: "create",
              subject: WorkspaceFile,
              conditions: { mimeType: "image/png" },
            },
          ]),
        );
        const input = { originalSource: "https://example.com/notes.txt" };
        await expect(service.importWorkspaceFile(input)).rejects.toThrow(
          "An authenticated workspace is required",
        );
        RequestContext.set(Workspace, workspace);

        await expect(service.importWorkspaceFile(input)).rejects.toThrow(
          "not allowed",
        );
        await expect(
          service.importWorkspaceFile(input, { background: true }),
        ).rejects.toThrow("not allowed");
        expect(queue.enqueue).not.toHaveBeenCalled();
        expect(copy).not.toHaveBeenCalled();
        expect(await em.count(File)).toBe(0);
        RequestContext.set(
          AuthAbility,
          new AuthAbility([
            {
              action: "create",
              subject: WorkspaceFile,
              conditions: { mimeType: "text/plain", status: FileStatus.READY },
            },
          ]),
        );
        const inlineId = randomUUID();
        const inlineKey = `files/2026/12/01/${inlineId}.txt`;
        prepare.mockResolvedValueOnce({
          ...upload,
          id: inlineId,
          key: inlineKey,
        });
        const ready = await service.importWorkspaceFile(input);
        expect(ready).toMatchObject({
          status: FileStatus.READY,
          storageKey: inlineKey,
          workspace: { id: workspace.id },
        });
        expect(copy).toHaveBeenCalledOnce();
        expect(queue.enqueue).not.toHaveBeenCalled();
        copy.mockClear();
        const file = await service.importWorkspaceFile(input, {
          background: true,
        });
        expect(file.status).toBe(FileStatus.PENDING);
        expect(copy).not.toHaveBeenCalled();
        expect(queue.enqueue).toHaveBeenCalledWith(file.id);
        RequestContext.set(
          AuthAbility,
          new AuthAbility([{ action: "manage", subject: WorkspaceFile }]),
        );
        const page = await service.listWorkspaceFiles({ first: 5 });
        expect(page.edges.map(({ node }) => node.id)).toEqual([ready.id]);
        expect((await service.getWorkspaceFile(file.id))?.status).toBe(
          FileStatus.PENDING,
        );
        await expect(
          service.updateWorkspaceFile(file.id, { alt: "pending" }),
        ).rejects.toMatchObject({ status: 404 });
        await RequestContext.run(
          () => {
            RequestContext.set(EntityManager, jobEm);
            return imports.processImport(file.id, true);
          },
          { type: "queue", parent: null, moduleRef },
        );
        expect((await em.fork().findOneOrFail(File, file.id)).status).toBe(
          FileStatus.READY,
        );
        expect(copy).toHaveBeenCalledOnce();
      },
      { type: "test", moduleRef },
    );
  } finally {
    await app.close();
  }
});

it("isolates file queries, edits and signed links across workspaces until retention deletes the object", async () => {
  const app = await createWorkspaceFilesApp();
  try {
    const orm = app.get(MikroORM);
    const em = orm.em.fork();
    await em.execute("create role authenticated nologin");
    await em.execute("create role anonymous nologin");
    await orm.schema.create();
    const workspace = em.create(Workspace, { name: "Images" });
    const other = em.create(Workspace, { name: "Notes" });
    const file = em.create(WorkspaceFile, {
      workspace,
      filename: "image.png",
      storageKey: "files/image.png",
      size: 10,
      mimeType: "image/png",
      status: FileStatus.READY,
    });
    await em.flush();

    const storage = app.get(FileStorageService);
    const links = app.get(FileLinkService);
    const sign = vi
      .spyOn(links, "createFileDownloadUrl")
      .mockResolvedValue("/signed");
    const remove = vi.spyOn(storage, "deleteObject").mockResolvedValue();
    const queue = app.get(ImportFileJob);
    vi.spyOn(queue, "enqueue").mockResolvedValue(undefined as never);
    const jobEm = orm.em.fork({ useContext: true });

    await em.execute(
      "grant select, insert, update on all tables in schema public to authenticated",
    );
    const requestEm = em.fork({ useContext: true });
    const selectWorkspace = (target: Workspace | null) => {
      if (target) {
        RequestContext.set(Workspace, target);
      } else {
        RequestContext.delete(Workspace);
      }
      // eslint-disable-next-line nest-boot/database-no-session-context-mutation -- Exercise file visibility across workspace changes on the same manager.
      requestEm.setSessionContext({
        role: "authenticated",
        variables: { "app.auth.workspace.id": target?.id ?? "" },
      });
    };
    const files = app.get(WorkspaceFileService);
    const resolver = app.get(WorkspaceFileResolver);
    const ownerResolver = app.get(WorkspaceFilesResolver);
    const scheduler = app.get(FileRetentionScheduler);
    const moduleRef = app.get(ModuleRef);

    await RequestContext.run(
      async () => {
        RequestContext.set(EntityManager, requestEm);
        const user = new User();
        RequestContext.set(User, user);
        const manageFiles = new AuthAbility([
          { action: "manage", subject: WorkspaceFile },
        ]);
        RequestContext.set(AuthAbility, manageFiles);
        const args = { first: 5, filter: { used: false } };
        // A caller with an ability must never read through the privileged base connection.
        await expect(files.getWorkspaceFile(file)).rejects.toThrow(
          "Unauthorized",
        );
        selectWorkspace(null);
        expect((await files.listWorkspaceFiles(args)).edges).toEqual([]);
        expect(await files.getWorkspaceFile(file)).toBeNull();
        selectWorkspace(workspace);
        expect(
          (await ownerResolver.files(workspace, args)).edges.map(
            ({ node }) => node.id,
          ),
        ).toEqual([file.id]);
        await expect(ownerResolver.files(other, args)).rejects.toThrow(
          "another workspace",
        );
        expect((await files.getWorkspaceFile(file))?.id).toBe(file.id);
        expect(await resolver.used(file)).toBe(false);
        selectWorkspace(other);
        expect((await ownerResolver.files(other, args)).edges).toEqual([]);
        expect(
          (await files.listWorkspaceFiles(args, { workspace: workspace.id }))
            .edges,
        ).toEqual([]);
        expect(await resolver.url(file)).toBeNull();
        expect(sign).not.toHaveBeenCalled();
        expect(await files.getWorkspaceFile(file.id)).toBeNull();
        expect(await files.getWorkspaceFile(file)).toBeNull();
        for (const target of [file.id, file]) {
          await expect(
            files.updateWorkspaceFile(target, { filename: "new.png" }),
          ).rejects.toThrow("File not found");
          await expect(files.deleteWorkspaceFile(target)).rejects.toThrow(
            "File not found",
          );
        }
        selectWorkspace(workspace);
        const detached = await em.fork().findOneOrFail(WorkspaceFile, file.id);
        detached.filename = "permitted.png";
        detached.storageKey = "wrong-key";
        RequestContext.set(
          AuthAbility,
          new AuthAbility([
            {
              action: "manage",
              subject: WorkspaceFile,
              conditions: { filename: detached.filename },
            },
          ]),
        );
        await expect(resolver.url(detached)).rejects.toThrow("not allowed");
        expect(sign).not.toHaveBeenCalled();
        await expect(
          files.updateWorkspaceFile(detached, { alt: "hidden" }),
        ).rejects.toThrow("not allowed");
        await expect(files.deleteWorkspaceFile(detached)).rejects.toThrow(
          "not allowed",
        );
        RequestContext.set(AuthAbility, manageFiles);
        expect((await files.getWorkspaceFile(file))?.id).toBe(file.id);
        expect((await ownerResolver.file(workspace, file.id))?.id).toBe(
          file.id,
        );
        const edits = {
          filename: "new.png",
          alt: "Preview",
          storageKey: "other.png",
          workspace: other,
          status: FileStatus.DELETING,
          size: 0,
        };
        await files.updateWorkspaceFile(file, edits);
        const updated = await em.fork().findOneOrFail(File, file.id);
        expect(updated).toMatchObject({
          filename: "new.png",
          alt: "Preview",
          storageKey: "files/image.png",
          status: FileStatus.READY,
          size: 10,
        });
        expect(updated.workspace?.id).toBe(workspace.id);
        await resolver.workspaceFileUpdate(file.id, { alt: null });
        expect(await em.fork().findOneOrFail(File, file.id)).toMatchObject({
          filename: "new.png",
          alt: null,
        });
        const view = file;
        expect(view.workspaceId).toBe(workspace.id);
        expect(view.createdById).toBeNull();
        expect(view.lastModifiedById).toBeNull();
        expect(await resolver.createdBy(view, workspace, null)).toBeNull();
        expect(await resolver.lastModifiedBy(view, workspace, null)).toBeNull();

        const actor = Object.assign(new WorkspaceMember(), {
          id: "019b7cd3-9dad-71d1-80b4-00c04fd430aa",
          workspace: ref(workspace),
        });
        const actorRef = ref(actor);
        vi.spyOn(actorRef, "load").mockResolvedValue(actor);
        const auditedView = Object.assign(new WorkspaceFile(), {
          createdBy: actorRef,
          lastModifiedBy: actorRef,
        });
        expect(auditedView.createdById).toBe(actor.id);
        expect(auditedView.lastModifiedById).toBe(actor.id);
        expect(await resolver.createdBy(auditedView, workspace, actor)).toBe(
          actor,
        );
        expect(
          await resolver.createdBy(auditedView, workspace, null),
        ).toBeNull();
        RequestContext.set(
          AuthAbility,
          new AuthAbility([
            { action: "manage", subject: WorkspaceFile },
            { action: "read", subject: WorkspaceMember },
          ]),
        );
        expect(await resolver.createdBy(auditedView, workspace, null)).toBe(
          actor,
        );
        expect(
          await resolver.lastModifiedBy(auditedView, other, null),
        ).toBeNull();
        RequestContext.set(AuthAbility, manageFiles);

        const pendingCreated = await resolver.workspaceFileCreate({
          originalSource: "https://example.com/queued.png",
        });
        expect(await resolver.url(pendingCreated)).toBeNull();
        await files.deleteWorkspaceFile(pendingCreated.id);
        expect(await resolver.url(detached)).toBe(`/signed#file=${file.id}`);
        expect(sign).toHaveBeenCalledWith(file.storageKey, {
          mimeType: "image/png",
          subject: `user:${user.id}`,
        });
        const where = { id: { $in: [file.id] } };
        expect(
          (await files.listWorkspaceFiles(args, { id: { $in: [] } })).edges,
        ).toEqual([]);
        expect(
          (await files.listWorkspaceFiles(args, where)).edges.map(
            ({ node }) => node.id,
          ),
        ).toEqual([file.id]);
        expect(await files.deleteWorkspaceFile(file)).toBe(file.id);
        await expect(resolver.workspaceFileDelete(file.id)).rejects.toThrow(
          "File not found",
        );
        await expect(
          files.updateWorkspaceFile(file, { alt: "stale" }),
        ).rejects.toThrow("File not found");
        expect(await resolver.url(view)).toBeNull();
        expect(sign).toHaveBeenCalledOnce();
        expect(await ownerResolver.file(workspace, file.id)).toBeNull();
        expect(await files.getWorkspaceFile(file)).toBeNull();
        expect(remove).not.toHaveBeenCalled();
        await RequestContext.run(
          () => {
            RequestContext.set(EntityManager, jobEm);
            return scheduler.purgeDeletedFiles();
          },
          { type: "queue", parent: null, moduleRef },
        );
        expect(remove).toHaveBeenCalledWith(file.storageKey);
        expect(await em.count(File)).toBe(0);
      },
      { type: "test", moduleRef },
    );
  } finally {
    await app.close();
  }
});

it("recovers a missed dispatch, retries transient failures, and never republishes a deleted file", async () => {
  const app = await createWorkspaceFilesApp();
  try {
    const orm = app.get(MikroORM);
    const em = orm.em.fork();
    await em.execute("create role authenticated nologin");
    await em.execute("create role anonymous nologin");
    await orm.schema.create();
    const workspace = em.create(Workspace, { name: "Imports" });
    await em.flush();

    const storage = app.get(FileStorageService);
    const queue = app.get(ImportFileJob);
    const enqueue = vi
      .spyOn(queue, "enqueue")
      .mockRejectedValueOnce(new Error("Redis unavailable"));
    const jobEm = orm.em.fork({ useContext: true });
    const imports = app.get(FileLifecycleService);
    const scheduler = app.get(FileRetentionScheduler);
    const moduleRef = app.get(ModuleRef);

    await RequestContext.run(
      async () => {
        RequestContext.set(EntityManager, jobEm);
        const ability = new AuthAbility([
          { action: "manage", subject: WorkspaceFile },
        ]);
        const newFile = () =>
          em.create(
            WorkspaceFile,
            { workspace, filename: "photo.png", status: FileStatus.PENDING },
            { persist: false },
          );
        const url = "https://example.com/photo.png";
        const file = await imports.submitImport(
          em,
          newFile(),
          url,
          ability,
          WorkspaceFile,
        );
        expect(file.status).toBe(FileStatus.PENDING);
        const read = (id: string) => em.fork().findOneOrFail(File, id);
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
        enqueue.mockResolvedValue({
          getState: async () => "waiting",
        } as Awaited<ReturnType<ImportFileJob["enqueue"]>>);
        await scheduler.dispatchFileImports();
        expect(enqueue).toHaveBeenNthCalledWith(2, file.id);
        // The worker should receive the source and creation date in the conditional update.
        const execute = vi.spyOn(jobEm.getConnection(), "execute");
        prepare.mockRejectedValueOnce(new Error("Temporary network error"));
        await expect(imports.processImport(file.id, false)).rejects.toThrow(
          "File import attempt failed",
        );
        expect.soft(execute).toHaveBeenCalledTimes(1);
        execute.mockRestore();
        expect(prepare).toHaveBeenCalledWith({ url }, false, {
          id: file.id,
          date: expect.any(Date),
        });
        prepare.mockResolvedValue(upload);
        copy.mockRejectedValueOnce(new Error("S3 unavailable"));
        await expect(imports.processImport(file.id, false)).rejects.toThrow(
          "File import attempt failed",
        );
        expect(await read(file.id)).toMatchObject({
          status: FileStatus.PROCESSING,
          storageKey: upload.key,
          originalSource: url,
        });
        await imports.processImport(file.id, true);
        await imports.processImport(file.id, true);
        expect(copy).toHaveBeenCalledTimes(2);
        expect(await read(file.id)).toMatchObject({
          status: FileStatus.READY,
          originalSource: null,
        });

        const failed = await imports.submitImport(
          em,
          newFile(),
          url,
          ability,
          WorkspaceFile,
        );
        prepare.mockRejectedValueOnce(new Error("Remote server unavailable"));
        await expect(imports.processImport(failed.id, true)).rejects.toThrow(
          "File import failed",
        );
        expect(await read(failed.id)).toMatchObject({
          status: FileStatus.FAILED,
          originalSource: null,
        });
        const deleting = await imports.submitImport(
          em,
          newFile(),
          url,
          ability,
          WorkspaceFile,
        );
        prepare.mockImplementationOnce(async () => {
          await em
            .fork()
            .nativeUpdate(
              File,
              { id: deleting.id },
              { status: FileStatus.DELETING, originalSource: null },
            );
          return upload;
        });
        await imports.processImport(deleting.id, true);
        expect(copy).toHaveBeenCalledTimes(2);
        expect((await read(deleting.id)).status).toBe(FileStatus.DELETING);

        const interrupted = await imports.submitImport(
          em,
          newFile(),
          url,
          ability,
          WorkspaceFile,
        );
        // A retry can start while reconciliation is reading the previous job's state.
        enqueue.mockResolvedValueOnce({
          getState: async () => {
            await em.fork().nativeUpdate(
              File,
              { id: interrupted.id },
              {
                status: FileStatus.PROCESSING,
              },
            );
            return "failed";
          },
        } as Awaited<ReturnType<ImportFileJob["enqueue"]>>);
        vi.spyOn(Date, "now").mockReturnValueOnce(Date.now() + 120_000);
        await scheduler.dispatchFileImports();
        expect.soft(await read(interrupted.id)).toMatchObject({
          status: FileStatus.PROCESSING,
          originalSource: url,
        });
        enqueue.mockResolvedValueOnce({
          getState: async () => "failed",
        } as Awaited<ReturnType<ImportFileJob["enqueue"]>>);
        vi.spyOn(Date, "now").mockReturnValueOnce(Date.now() + 120_000);
        await scheduler.dispatchFileImports();
        expect(await read(interrupted.id)).toMatchObject({
          status: FileStatus.FAILED,
          originalSource: null,
        });
      },
      { type: "test", moduleRef },
    );
  } finally {
    await app.close();
  }
});
