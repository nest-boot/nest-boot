import { randomUUID } from "node:crypto";

import { IsolationLevel, MikroORM, type Ref } from "@mikro-orm/core";
import { Entity, Unique } from "@mikro-orm/decorators/legacy";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { mixinWorkspace, Workspace, WorkspaceManyToOne } from "@nest-boot/auth";
import { BaseEntity, DatabaseModule } from "@nest-boot/database";
import { Test } from "@nestjs/testing";

import {
  createFileMapping,
  FileStatus,
  mixinWorkspaceFile,
  WorkspaceFile,
} from "../../src/index.js";
import { testRepositories } from "../fixtures/repositories.fixture.js";

@Entity()
class Report extends mixinWorkspace(BaseEntity) {}

@Entity()
@Unique({ properties: ["report"] })
class ReportFile extends mixinWorkspaceFile(BaseEntity) {
  @WorkspaceManyToOne(() => Report, { deleteRule: "cascade" })
  report!: Ref<Report>;
}
@Entity()
@Unique({ properties: ["report", "file"] })
class ReportImage extends mixinWorkspaceFile(BaseEntity) {
  @WorkspaceManyToOne(() => Report, { deleteRule: "cascade" })
  report!: Ref<Report>;
}

it.runIf(/^postgres(?:ql)?:/i.test(process.env.DATABASE_URL ?? ""))(
  "enforces business uniqueness and cascades native deletes and prevents rekeys",
  async () => {
    const schema = `file_owner_${randomUUID().replaceAll("-", "")}`;
    const app = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          schema,
          ...createFileMapping([ReportFile, ReportImage], { user: false }),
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
      expect(await orm.schema.getUpdateSchemaSQL({ schema, wrap: false })).toBe(
        "",
      );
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
      for (const isolationLevel of [
        IsolationLevel.REPEATABLE_READ,
        IsolationLevel.SERIALIZABLE,
      ]) {
        const stale = em.create(Report, { workspace });
        await em.flush();
        await expect(
          other.transactional(
            async (reader) => {
              await reader.findOneOrFail(Report, stale.id);
              await em.transactional((writer) => {
                writer.create(ReportFile, {
                  workspace: workspace.id,
                  report: stale.id,
                  file: file.id,
                });
              });
              await reader.nativeDelete(Report, stale.id);
            },
            { isolationLevel },
          ),
        ).rejects.toMatchObject({ code: "40001" });
        expect(await em.count(Report, { id: stale.id })).toBe(1);
        expect(await em.count(ReportFile, { report: { id: stale.id } })).toBe(
          1,
        );
        await em.nativeDelete(Report, stale.id);
      }
      em.create(ReportFile, { workspace, report: owner, file });
      await em.flush();
      const otherFile = em.create(WorkspaceFile, {
        workspace,
        filename: "other",
        status: FileStatus.READY,
      });
      await em.flush();
      await expect(
        other.transactional((tx) => {
          tx.create(ReportFile, {
            workspace: workspace.id,
            report: owner.id,
            file: otherFile.id,
          });
        }),
      ).rejects.toMatchObject({ code: "23505" });
      await expect(other.execute(rekey, params)).rejects.toMatchObject({
        code: "23503",
      });
      await expect(other.execute(move, moveParams)).rejects.toMatchObject({
        code: "23503",
      });
      await other.nativeDelete(Report, owner.id);
      expect(await other.count(ReportFile)).toBe(0);
    } finally {
      try {
        await em.execute(`drop schema if exists "${schema}" cascade`);
      } finally {
        await app.close();
      }
    }
  },
);

it.runIf(/^postgres(?:ql)?:/i.test(process.env.DATABASE_URL ?? ""))(
  "updates usage filters without view DDL when changing reference tables",
  async () => {
    const schema = `usage_${randomUUID().replaceAll("-", "")}`;
    const open = (images: boolean) =>
      Test.createTestingModule({
        imports: [
          DatabaseModule.forRoot({
            schema,
            ...createFileMapping(
              images ? [ReportFile, ReportImage] : [ReportFile],
              { user: false },
            ),
          }),
        ],
      }).compile();
    const initial = await open(false);
    const orm = initial.get(MikroORM);
    const em = orm.em.fork() as SqlEntityManager;
    try {
      for (const role of ["anonymous", "authenticated"]) {
        await em.execute(`do $$ begin create role "${role}" nologin noinherit;
        exception when duplicate_object or unique_violation then null; end $$`);
      }
      await orm.schema.create();
      const workspace = em.create(Workspace, { name: "Publishing" });
      const owner = em.create(Report, { workspace });
      const file = em.create(WorkspaceFile, {
        workspace,
        filename: "a",
        status: FileStatus.READY,
      });
      await em.flush();
      for (const images of [true, false]) {
        const app = await open(images);
        try {
          const next = app.get(MikroORM);
          const tx = next.em.fork() as SqlEntityManager;
          const sql = await next.schema.getUpdateSchemaSQL({
            schema,
            wrap: false,
          });
          expect(sql).not.toMatch(/file_usage|create view|drop view/i);
          await next.schema.update({ schema });
          expect(
            await next.schema.getUpdateSchemaSQL({ schema, wrap: false }),
          ).toBe("");
          if (images) {
            const report = await tx.findOneOrFail(Report, owner.id);
            tx.create(ReportImage, {
              workspace: workspace.id,
              report,
              file: file.id,
            });
            await tx.flush();
          }
          expect(
            await tx.count(WorkspaceFile, { id: file.id, used: true }),
          ).toBe(images ? 1 : 0);
          expect(await testRepositories(tx).file.loadUsed(file.id)).toBe(
            images,
          );
        } finally {
          await app.close();
        }
      }
    } finally {
      await em.execute(`drop schema if exists "${schema}" cascade`);
      await initial.close();
    }
  },
);
