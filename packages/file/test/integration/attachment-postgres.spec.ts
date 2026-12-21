import { randomUUID } from "node:crypto";

import {
  type Connection,
  IsolationLevel,
  MikroORM,
  type Ref,
  ref,
} from "@mikro-orm/core";
import { Entity, Unique } from "@mikro-orm/decorators/legacy";
import type { SqlEntityManager } from "@mikro-orm/sql";
import {
  AuthAbility,
  mixinWorkspace,
  Workspace,
  WorkspaceManyToOne,
} from "@nest-boot/auth";
import { BaseEntity, DatabaseModule } from "@nest-boot/database";
import { Test } from "@nestjs/testing";

import {
  createFileMapping,
  File,
  FileModule,
  FileStatus,
  mixinWorkspaceFile,
  WorkspaceFile,
  WorkspaceFileModule,
} from "../../src/index.js";
import { ImportFileJob } from "../../src/jobs/import-file.job.js";
import { FileLifecycleService } from "../../src/services/file-lifecycle.service.js";
import { FileStorageService } from "../../src/services/file-storage.service.js";
import { testRepositories } from "../fixtures/repositories.fixture.js";

// Keep the PostgreSQL cases in one Vitest worker. MikroORM lists tables
// across schemas before resolving their indexes, so dropping another test's
// schema between those queries invalidates the list.
const postgresTest = it.runIf(
  /^postgres(?:ql)?:/i.test(process.env.DATABASE_URL ?? ""),
);

/**
 * @param connection - PostgreSQL connection for creating the roles used by file policies.
 */
async function ensureRoles(connection: Connection) {
  for (const role of ["anonymous", "authenticated"]) {
    await connection.execute(`do $$ begin create role "${role}" nologin noinherit;
      exception when duplicate_object or unique_violation then null; end $$`);
  }
}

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

postgresTest(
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
      await ensureRoles(em.getConnection());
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

postgresTest(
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
      await ensureRoles(em.getConnection());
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

postgresTest.each(["publication", "queued import"] as const)(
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
      await ensureRoles(connection);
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
