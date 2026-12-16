import { MikroORM, PgliteDriver } from "@mikro-orm/pglite";
import { Workspace } from "@nest-boot/auth";
import { DatabaseModule } from "@nest-boot/database";
import { RequestContext } from "@nest-boot/request-context";
import { ModuleRef } from "@nestjs/core";
import { Test } from "@nestjs/testing";

import {
  createFileMapping,
  FileStatus,
  WorkspaceFile,
} from "../../src/index.js";
import { ImportFileJob } from "../../src/jobs/import-file.job.js";
import { FileRepository } from "../../src/repositories/file.repository.js";
import { FileRetentionScheduler } from "../../src/schedulers/file-retention.scheduler.js";
import { FileLifecycleService } from "../../src/services/file-lifecycle.service.js";
import { FileStorageService } from "../../src/services/file-storage.service.js";

it("reconciles only the files visible to each concurrent workspace task", async () => {
  const dispatched: [string, string][] = [];
  const mapping = createFileMapping([], { user: false });
  const app = await Test.createTestingModule({
    imports: [
      DatabaseModule.forRoot({
        driver: PgliteDriver,
        dbName: "memory://",
        ...mapping,
        entities: [...mapping.entities, Workspace],
        session: () => ({
          role: "authenticated",
          variables: { "app.auth.workspace.id": RequestContext.current().id },
        }),
      }),
    ],
    providers: [
      FileRetentionScheduler,
      FileLifecycleService,
      FileRepository,
      { provide: FileStorageService, useValue: {} },
      {
        provide: ImportFileJob,
        useValue: {
          enqueue(id: string) {
            dispatched.push([RequestContext.current().id, id]);
            return { getState: async () => "waiting" };
          },
        },
      },
    ],
  }).compile();
  try {
    await app.init();
    const orm = app.get(MikroORM);
    const seed = orm.em.fork();
    await seed.execute("create role authenticated nologin");
    await seed.execute("create role anonymous nologin");
    await orm.schema.create();
    await seed.execute(
      "grant select on all tables in schema public to authenticated",
    );
    const fixtures = ["first", "second"].map((name) => {
      const workspace = seed.create(Workspace, { name });
      const file = seed.create(WorkspaceFile, {
        workspace,
        filename: name,
        originalSource: "https://example.com/image.png",
        status: FileStatus.PENDING,
        updatedAt: new Date(0),
      });
      return [workspace.id, file.id] as const;
    });
    await seed.flush();
    const scheduler = app.get(FileRetentionScheduler);
    await Promise.all(
      fixtures.map(([workspaceId]) =>
        RequestContext.run(() => scheduler.dispatchFileImports(), {
          type: "queue",
          moduleRef: app.get(ModuleRef),
          id: workspaceId,
        }),
      ),
    );
    expect(dispatched.sort()).toEqual(fixtures.sort());
  } finally {
    await app.close();
  }
});
