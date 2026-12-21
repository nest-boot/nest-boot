import { randomUUID } from "node:crypto";

import { MikroORM, ref } from "@mikro-orm/core";
import { AuthAbility, Workspace } from "@nest-boot/auth";
import { DatabaseModule } from "@nest-boot/database";
import { Test } from "@nestjs/testing";

import {
  File,
  FileModule,
  FileStatus,
  WorkspaceFile,
  WorkspaceFileModule,
} from "../../src/index.js";
import { ImportFileJob } from "../../src/jobs/import-file.job.js";
import { FileLifecycleService } from "../../src/services/file-lifecycle.service.js";
import { FileStorageService } from "../../src/services/file-storage.service.js";

it
  .runIf(/^postgres(?:ql)?:/i.test(process.env.DATABASE_URL ?? ""))
  .each(["publication", "queued import"] as const)(
  "commits only the pending file during %s when the outer transaction rolls back",
  async (operation) => {
    const schema = `file_publication_${randomUUID().replaceAll("-", "")}`;
    const enqueue = vi.fn().mockResolvedValue(undefined);
    const app = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({ schema, entities: [] }),
        FileModule.forRoot({ s3: { bucket: "test" } }),
        WorkspaceFileModule,
      ],
    })
      .overrideProvider(ImportFileJob)
      .useValue({ enqueue })
      .compile();
    const orm = app.get(MikroORM);
    const em = orm.em.fork();
    const connection = em.getConnection();
    try {
      for (const role of ["anonymous", "authenticated"]) {
        await connection.execute(`do $$ begin create role "${role}" nologin noinherit;
          exception when duplicate_object or unique_violation then null; end $$`);
      }
      await orm.schema.create();
      const workspace = em.create(Workspace, { name: "File publication" });
      await em.flush();
      const file = em.create(
        WorkspaceFile,
        {},
        { partial: true, persist: false },
      );
      file.filename = "file.txt";
      const id = file.id;
      const key = `files/${id}.txt`;
      const source = "https://example.test/staged.txt";
      const copy = vi.fn().mockResolvedValue(undefined);
      vi.spyOn(app.get(FileStorageService), "prepareUpload").mockResolvedValue({
        id,
        key,
        size: 3,
        contentType: "text/plain",
        copy,
      });
      const files = app.get(FileLifecycleService);
      const rollback = new Error("Roll back the owner transaction");
      await expect(
        em.transactional(async (tx) => {
          const owner = await tx.findOneOrFail(Workspace, workspace.id);
          owner.name = "Uncommitted owner edit";
          file.workspace = ref(owner);
          if (operation === "publication") {
            await files.createReadyFile(tx, file, { url: source });
            expect(copy).toHaveBeenCalledOnce();
            const published = await tx.findOneOrFail(File, id, {
              refresh: true,
            });
            expect(published.status).toBe(FileStatus.READY);
          } else {
            const ability = new AuthAbility([
              { action: "create", subject: WorkspaceFile },
            ]);
            await files.submitImport(tx, file, source, ability, WorkspaceFile);
            expect(enqueue).toHaveBeenCalledWith(id);
          }
          throw rollback;
        }),
      ).rejects.toBe(rollback);

      const reader = orm.em.fork();
      const owner = await reader.findOneOrFail(Workspace, workspace.id);
      expect(owner.name).toBe("File publication");
      const reserved = await reader.findOneOrFail(File, id, { filters: false });
      expect(reserved).toBeInstanceOf(WorkspaceFile);
      expect(reserved).toMatchObject({
        status: FileStatus.PENDING,
        storageKey: operation === "publication" ? key : null,
        originalSource: operation === "queued import" ? source : null,
      });
    } finally {
      try {
        await connection.execute(`drop schema if exists "${schema}" cascade`);
      } finally {
        await app.close();
      }
    }
  },
);
