import { randomUUID } from "node:crypto";

import { IsolationLevel, MikroORM } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { mixinWorkspace, Workspace } from "@nest-boot/auth";
import { BaseEntity, DatabaseModule } from "@nest-boot/database";
import { Test } from "@nestjs/testing";

import {
  createFileMapping,
  FileReference,
  FileStatus,
  replaceFileReferences,
  WorkspaceFile,
} from "../../src/index.js";

@Entity()
class Report extends mixinWorkspace(BaseEntity) {}

it.runIf(/^postgres(?:ql)?:/i.test(process.env.DATABASE_URL ?? ""))(
  "preserves native owner foreign keys under snapshot isolation",
  async () => {
    const schema = `file_owner_${randomUUID().replaceAll("-", "")}`;
    const app = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          schema,
          ...createFileMapping([Report], { user: false }),
        }),
      ],
    }).compile();
    const orm = app.get(MikroORM);
    const em = orm.em.fork() as SqlEntityManager;
    try {
      for (const role of ["anonymous", "authenticated"]) {
        await em.execute(`do $$ begin create role "${role}" nologin noinherit;
        exception when duplicate_object or unique_violation then null; end $$`);
      }
      await orm.schema.create();
      expect(await orm.schema.getUpdateSchemaSQL({ wrap: false })).toBe("");
      const workspace = em.create(Workspace, { name: "Reports" });
      const owner = em.create(Report, { workspace });
      const file = em.create(WorkspaceFile, {
        workspace,
        filename: "report",
        storageKey: "report",
        mimeType: "text/plain",
        size: 10,
        status: FileStatus.READY,
      });
      await em.flush();
      const other = em.fork();
      for (const isolationLevel of [
        IsolationLevel.REPEATABLE_READ,
        IsolationLevel.SERIALIZABLE,
      ]) {
        await expect(
          other.transactional(
            async (reader) => {
              await reader.findOneOrFail(Report, owner.id);
              await em.transactional(async (writer) => {
                await replaceFileReferences(writer, owner, [file.id]);
              });
              await reader.nativeDelete(Report, owner.id);
            },
            { isolationLevel },
          ),
        ).rejects.toMatchObject({ code: "40001" });
        expect(await em.count(Report, { id: owner.id })).toBe(1);
        expect(await em.count(FileReference, { ownerId: owner.id })).toBe(1);
        await em.nativeDelete(FileReference, { ownerId: owner.id });
      }
    } finally {
      try {
        await em.execute(`drop schema if exists "${schema}" cascade`);
      } finally {
        await app.close();
      }
    }
  },
);
