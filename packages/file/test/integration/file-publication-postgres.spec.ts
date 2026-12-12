import { randomUUID } from "node:crypto";

import { MikroORM, ref } from "@mikro-orm/core";
import { Workspace } from "@nest-boot/auth";
import { DatabaseModule } from "@nest-boot/database";
import { Test } from "@nestjs/testing";

import {
  File,
  FileModule,
  FileStatus,
  WorkspaceFile,
  WorkspaceFileModule,
} from "../../src/index.js";
import { FileLifecycleService } from "../../src/services/file-lifecycle.service.js";
import { FileStorageService } from "../../src/services/file-storage.service.js";

it.runIf(/^postgres(?:ql)?:/i.test(process.env.DATABASE_URL ?? ""))(
  "rolls back file publication while preserving the committed storage key on PostgreSQL",
  async () => {
    const schema = `file_publication_${randomUUID().replaceAll("-", "")}`;
    const app = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({ schema, entities: [] }),
        FileModule.forRoot({ s3: { bucket: "test" } }),
        WorkspaceFileModule,
      ],
    }).compile();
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
      const file = new WorkspaceFile();
      file.workspace = ref(workspace);
      const id = file.id;
      const key = `files/${id}.txt`;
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
          await files.createReadyFile(tx, file, {
            url: "https://example.test/staged.txt",
          });
          expect(copy).toHaveBeenCalledOnce();
          const published = await tx.findOneOrFail(File, id, { refresh: true });
          expect(published.status).toBe(FileStatus.READY);
          throw rollback;
        }),
      ).rejects.toBe(rollback);

      const reserved = await orm.em
        .fork()
        .findOneOrFail(File, id, { filters: false });
      expect(reserved).toMatchObject({
        status: FileStatus.PENDING,
        storageKey: key,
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
