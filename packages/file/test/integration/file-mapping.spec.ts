import { EntityManager } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import { MikroORM, PgliteDriver } from "@mikro-orm/pglite";
import { Workspace } from "@nest-boot/auth";
import { BaseEntity, DatabaseModule } from "@nest-boot/database";
import { QueueManager } from "@nest-boot/queue";
import { RequestContext } from "@nest-boot/request-context";
import { ScheduleRegistry } from "@nest-boot/schedule";
import { ModuleRef } from "@nestjs/core";
import { Test, type TestingModuleBuilder } from "@nestjs/testing";

import {
  FileModule,
  FileStatus,
  mixinWorkspaceFile,
  WorkspaceFile,
  WorkspaceFileModule,
} from "../../src/index.js";
import { FileRepository } from "../../src/repositories/file.repository.js";

/**
 * Compiles and initializes a Nest testing module with Redis queue/schedule bootstrap disabled.
 * @param builder - Nest testing module builder.
 * @returns Initialized Nest testing module.
 */
async function initApp(builder: TestingModuleBuilder) {
  const app = await builder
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

it("keeps a stable schema and reports no usage when no attachments are registered", async () => {
  const app = await initApp(
    Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [],
        }),
        FileModule.forRoot({ s3: { bucket: "test" } }),
        WorkspaceFileModule,
      ],
    }),
  );
  try {
    const orm = app.get(MikroORM);
    const em = orm.em.fork();
    await em.execute("create role authenticated nologin");
    await em.execute("create role anonymous nologin");
    await orm.schema.create();
    expect(await orm.schema.getUpdateSchemaSQL({ wrap: false })).toBe("");

    const workspace = em.create(Workspace, { name: "Documents" });
    const file = em.create(WorkspaceFile, {
      workspace,
      filename: "notes.txt",
      status: FileStatus.READY,
    });
    await em.flush();

    const plain = await em.fork().findOneOrFail(WorkspaceFile, file.id);
    expect(plain.used).toBeUndefined();
    const unused = await em
      .fork()
      .findOneOrFail(
        WorkspaceFile,
        { used: false },
        { fields: ["id", "used"] },
      );
    expect(unused.used).toBe(false);
  } finally {
    await app.close();
  }
});

@Entity()
class DocumentAttachment extends mixinWorkspaceFile(BaseEntity) {}

it("loads usage only on demand and batches file IDs without caching stale results", async () => {
  const queries: string[] = [];
  const app = await initApp(
    Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [],
          debug: true,
          logger: (message) => {
            queries.push(message);
          },
        }),
        FileModule.forRoot({ s3: { bucket: "test" } }),
        FileModule.forFeature([DocumentAttachment]),
      ],
    }),
  );
  try {
    const orm = app.get(MikroORM);
    const em = orm.em.fork();
    await em.execute("create role authenticated nologin");
    await em.execute("create role anonymous nologin");
    await orm.schema.create();
    await em.execute(
      "grant select on all tables in schema public to authenticated",
    );
    const workspace = em.create(Workspace, { name: "Visible" });
    const other = em.create(Workspace, { name: "Other" });
    const create = (owner: Workspace, filename: string) =>
      em.create(WorkspaceFile, {
        workspace: owner,
        filename,
        status: FileStatus.READY,
      });
    const linked = create(workspace, "linked");
    const free = create(workspace, "free");
    const foreign = create(other, "foreign");
    const link = em.create(DocumentAttachment, { workspace, file: linked });
    em.create(DocumentAttachment, { workspace: other, file: foreign });
    await em.flush();

    const reader = em.fork({
      useContext: true,
      session: {
        role: "authenticated",
        variables: { "app.auth.workspace.id": workspace.id },
      },
    });
    const repository = app.get(FileRepository);
    await RequestContext.run(
      async () => {
        RequestContext.set(EntityManager, reader);
        queries.length = 0;
        expect(await reader.findAll(WorkspaceFile)).toHaveLength(2);
        expect(queries.join(" ")).not.toContain("document_attachment");
        const filtered = await reader.find(WorkspaceFile, { used: true });
        expect(filtered.map((row) => row.id)).toEqual([linked.id]);
        expect(filtered[0].used).toBeUndefined();

        queries.length = 0;
        expect(
          await Promise.all(
            [free, linked, foreign, linked].map((file) =>
              repository.loadUsed(file.id),
            ),
          ),
        ).toEqual([false, true, false, true]);
        expect(
          queries.filter((sql) => sql.includes("document_attachment")),
        ).toHaveLength(1);
        await em.remove(link).flush();
        expect(await repository.loadUsed(linked.id)).toBe(false);
      },
      { type: "test", moduleRef: app.get(ModuleRef) },
    );
  } finally {
    await app.close();
  }
});
