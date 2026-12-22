import type { Ref } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import { MikroORM, PgliteDriver } from "@mikro-orm/pglite";
import { mixinWorkspace, Workspace, WorkspaceManyToOne } from "@nest-boot/auth";
import { BaseEntity, DatabaseModule } from "@nest-boot/database";
import { QueueManager } from "@nest-boot/queue";
import { RequestContext } from "@nest-boot/request-context";
import { ScheduleRegistry } from "@nest-boot/schedule";
import { ModuleRef } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import * as fc from "fast-check";

import {
  File,
  FileModule,
  FileStatus,
  mixinWorkspaceFile,
  WorkspaceFile,
} from "../../src/index.js";
import { FileLifecycleService } from "../../src/services/file-lifecycle.service.js";
import { FileStorageService } from "../../src/services/file-storage.service.js";

afterEach(() => {
  vi.restoreAllMocks();
});

@Entity()
class Page extends mixinWorkspace(BaseEntity) {}
@Entity()
class PageFile extends mixinWorkspaceFile(BaseEntity) {
  @WorkspaceManyToOne(() => Page, { deleteRule: "cascade" })
  page!: Ref<Page>;
}

/**
 * Compiles and initializes a Nest testing module with {@link PageFile} registered.
 * @returns Initialized Nest testing module.
 */
async function createPageFilesApp() {
  const app = await Test.createTestingModule({
    imports: [
      DatabaseModule.forRoot({
        driver: PgliteDriver,
        dbName: "memory://",
        entities: [Page],
      }),
      FileModule.forRoot({ s3: { bucket: "test" } }),
      FileModule.forFeature([PageFile]),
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

it("keeps detached files and owner timestamps intact, and retries explicit deletions", async () => {
  const app = await createPageFilesApp();
  try {
    const orm = app.get(MikroORM);
    const em = orm.em.fork();
    await em.execute("create role authenticated nologin");
    await em.execute("create role anonymous nologin");
    await orm.schema.create();
    const storage = app.get(FileStorageService);
    const remove = vi
      .spyOn(storage, "deleteObject")
      .mockResolvedValue(undefined);
    const lifecycle = app.get(FileLifecycleService);
    const moduleRef = app.get(ModuleRef);
    const purge = () =>
      RequestContext.run(() => lifecycle.purgeDeletedFiles(), {
        type: "queue",
        moduleRef,
      });

    const workspace = em.create(Workspace, { name: "Files" });
    const page = em.create(Page, { workspace });
    const other = em.create(Page, { workspace });
    const create = (filename: string, status = FileStatus.READY) =>
      em.create(WorkspaceFile, {
        workspace,
        filename,
        storageKey: filename,
        status,
        createdAt: new Date("2020-01-01"),
      });
    const keep = create("library");
    const shared = create("shared");
    create("never-attached");
    await em.flush();
    const changedAt = async () =>
      (await em.fork().findOneOrFail(Page, page.id)).updatedAt.getTime();
    const before = await changedAt();
    const links = [keep, shared].map((file) =>
      em.create(PageFile, { workspace, page, file }),
    );
    em.create(PageFile, { workspace, page: other, file: shared });
    await em.flush();
    expect(await changedAt()).toBe(before);
    await em.remove(links).flush();
    expect(await changedAt()).toBe(before);
    await purge();
    expect(remove).not.toHaveBeenCalled();
    await expect(
      em.transactional(async (tx) => {
        await tx.remove(tx.getReference(Page, other.id)).flush();
        expect(await tx.count(PageFile)).toBe(0);
        throw new Error("rollback");
      }),
    ).rejects.toThrow("rollback");
    await purge();
    expect(remove).not.toHaveBeenCalled();
    expect(await em.count(PageFile)).toBe(1);
    await em.nativeDelete(Page, other.id);
    expect(await em.count(PageFile)).toBe(0);
    expect(await em.count(File)).toBe(3);
    const finalLink = em.create(PageFile, { workspace, page, file: shared });
    await em.flush();
    await purge();
    expect(remove).not.toHaveBeenCalled();
    expect(await em.count(PageFile)).toBe(1);
    await em.remove(finalLink).flush();
    await purge();
    expect(remove).not.toHaveBeenCalled();
    expect(
      await em.fork().findOneOrFail(File, shared.id, { populate: ["used"] }),
    ).toMatchObject({
      status: FileStatus.READY,
      used: false,
      storageKey: "shared",
    });

    await em.nativeUpdate(
      File,
      { id: shared.id },
      { status: FileStatus.DELETING },
    );
    remove.mockRejectedValueOnce(new Error("S3 unavailable"));
    await expect(purge()).rejects.toThrow(/clean up/);
    expect(
      (await em.fork().findOneOrFail(File, shared.id, { filters: false }))
        .status,
    ).toBe(FileStatus.DELETING);
    await purge();
    expect(remove.mock.calls).toEqual([["shared"], ["shared"]]);
    expect(await em.count(File, {}, { filters: false })).toBe(2);

    em.clear();
    // The deletion scan must advance past a full batch while the result set shrinks.
    const batch = Array.from({ length: 101 }, (_, n) =>
      create(`batch-${n}`, FileStatus.DELETING),
    );
    await em.flush();
    remove.mockClear();
    await purge();
    expect(remove.mock.calls.map(([key]) => key).sort()).toEqual(
      batch.map((file) => file.storageKey).sort(),
    );
    expect(await em.fork().count(File, {}, { filters: false })).toBe(2);
  } finally {
    await app.close();
  }
});

it("keeps all ready files across mixed ORM writes, detachments and owner deletions", async () => {
  const app = await createPageFilesApp();
  try {
    const orm = app.get(MikroORM);
    const em = orm.em.fork();
    await em.execute("create role authenticated nologin");
    await em.execute("create role anonymous nologin");
    await orm.schema.create();
    const storage = app.get(FileStorageService);
    const remove = vi
      .spyOn(storage, "deleteObject")
      .mockResolvedValue(undefined);
    const lifecycle = app.get(FileLifecycleService);
    const moduleRef = app.get(ModuleRef);
    const purge = () =>
      RequestContext.run(() => lifecycle.purgeDeletedFiles(), {
        type: "queue",
        moduleRef,
      });

    const scenario = fc.record({
      refs: fc.uniqueArray(fc.integer({ min: 0, max: 3 })),
      action: fc.constantFrom("keep", "remove", "native", "detach"),
    });
    await fc.assert(
      fc.property(
        fc.array(scenario, { minLength: 1, maxLength: 5 }),
        async (steps) => {
          const tx = em.fork();
          const workspace = tx.create(Workspace, { name: "Library" });
          const files = [0, 1, 2, 3].map((i) =>
            tx.create(WorkspaceFile, {
              workspace,
              filename: String(i),
              storageKey: `${workspace.id}-${i}`,
              status: FileStatus.READY,
            }),
          );
          const pages = steps.map(() => tx.create(Page, { workspace }));
          await tx.flush();
          for (const [i, { refs, action }] of steps.entries()) {
            const page = pages[i];
            const links = refs.map((index) =>
              tx.create(PageFile, { workspace, page, file: files[index] }),
            );
            await tx.flush();
            if (action === "remove") {
              await tx.remove(page).flush();
            }
            if (action === "native") {
              await tx.nativeDelete(Page, page.id);
            }
            if (action === "detach") {
              await tx.remove(links).flush();
            }
          }
          await purge();
          expect(remove).not.toHaveBeenCalled();
          expect(await em.count(PageFile, { workspace: workspace.id })).toBe(
            steps.reduce(
              (total, step) =>
                total + (step.action === "keep" ? step.refs.length : 0),
              0,
            ),
          );
          expect(
            await em.count(
              File,
              { workspace: workspace.id },
              { filters: false },
            ),
          ).toBe(files.length);
        },
      ),
      { numRuns: 15 },
    );
  } finally {
    await app.close();
  }
});
