import { randomUUID } from "node:crypto";

import { MikroORM, type Ref } from "@mikro-orm/core";
import { Entity, ManyToOne } from "@mikro-orm/decorators/legacy";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { Workspace } from "@nest-boot/auth";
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
class Report extends BaseEntity {
  // This scope is not part of a unique key, so updating it does not acquire FOR UPDATE.
  @ManyToOne(() => Workspace, { ref: true })
  workspace!: Ref<Workspace>;
}

it.runIf(/^postgres(?:ql)?:/i.test(process.env.DATABASE_URL ?? ""))(
  "protects owner keys during and after reference creation, then cleans up on deletion",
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
      const destination = em.create(Workspace, { name: "Destination" });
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
      const rekey = `update "${schema}".report set id = ? where id = ?`;
      const params = [randomUUID(), owner.id];
      const move = `update "${schema}".report set workspace_id = ? where id = ?`;
      const moveParams = [destination.id, owner.id];
      await em.transactional(async (tx) => {
        await replaceFileReferences(tx, owner, [file.id]);
        await tx.flush();
        // FOR KEY SHARE permits ordinary changes but blocks a concurrent rekey.
        await other.transactional(async (concurrent) => {
          await concurrent.execute("set local lock_timeout='150ms'");
          await concurrent.execute(
            `update "${schema}".report set updated_at = now() where id = ?`,
            [owner.id],
          );
        });
        for (const [sql, values] of [
          [rekey, params],
          [move, moveParams],
        ] as const) {
          await expect(
            other.transactional(async (concurrent) => {
              await concurrent.execute("set local lock_timeout='150ms'");
              await concurrent.execute(sql, values);
            }),
          ).rejects.toMatchObject({ code: "55P03" });
        }
        await expect(
          other.transactional(async (concurrent) => {
            await concurrent.execute("set local lock_timeout='150ms'");
            await concurrent.nativeDelete(Report, owner.id);
          }),
        ).rejects.toThrow(/lock timeout/i);
      });
      await expect(other.execute(move, moveParams)).rejects.toMatchObject({
        code: "23503",
      });
      await expect(other.execute(rekey, params)).rejects.toMatchObject({
        code: "23503",
      });
      expect(await other.count(FileReference, { ownerId: owner.id })).toBe(1);
      await other.nativeDelete(Report, owner.id);
      expect(await other.count(FileReference)).toBe(0);
    } finally {
      try {
        await em.execute(`drop schema if exists "${schema}" cascade`);
      } finally {
        await app.close();
      }
    }
  },
);
