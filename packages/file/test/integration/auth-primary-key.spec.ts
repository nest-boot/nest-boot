import { MikroORM } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import type { MikroORM as PgliteORM } from "@mikro-orm/pglite";
import { AuthModule, Workspace } from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";
import { Test } from "@nestjs/testing";

import {
  File,
  FileModule,
  FileStatus,
  FileUsage,
  mixinWorkspaceFile,
  UserFileModule,
  WorkspaceFile,
  WorkspaceFileModule,
} from "../../src/index.js";
import { FileTestModule } from "../fixtures/file-test.module.js";

it("keeps UUID file keys when Auth owners and audit actors use bigint", async () => {
  let id = 9007199254740992n;
  const app = await Test.createTestingModule({
    imports: [
      FileTestModule,
      AuthModule.forRoot({
        features: { workspace: { enabled: true } },
        primaryKey: { type: "bigint", generate: () => String(++id) },
      }),
      FileModule.forRoot({ s3: { bucket: "test" } }),
      UserFileModule,
      WorkspaceFileModule,
    ],
  }).compile();
  try {
    const orm = app.get<PgliteORM>(MikroORM);
    await orm.em.execute("create role authenticated nologin");
    await orm.em.execute("create role anonymous nologin");
    await orm.schema.create();
    expect(orm.getMetadata(File).properties.id.columnTypes).toEqual(["uuid"]);
    expect(orm.getMetadata(Workspace).properties.id.columnTypes).toEqual([
      "bigint",
    ]);
    expect(
      orm
        .getMetadata(File)
        .triggers.find(({ name }) => name === "set_last_modified_by")?.body,
    ).toContain("::bigint");
  } finally {
    await app.close();
  }
});

@Entity()
class WorkspaceAttachment extends mixinWorkspaceFile(BaseEntity) {}

it("uses file keys independently of the registered owner and Auth keys", async () => {
  let next = 9007199254740992n;
  const app = await Test.createTestingModule({
    imports: [
      FileTestModule,
      AuthModule.forRoot({ features: { workspace: { enabled: true } } }),
      FileModule.forRootAsync({
        useFactory: () => ({
          s3: { bucket: "test" },
          primaryKey: { type: "bigint", generate: () => String(++next) },
        }),
      }),
      FileModule.forFeature([WorkspaceAttachment]),
    ],
  }).compile();
  try {
    const orm = app.get<PgliteORM>(MikroORM);
    await orm.em.execute("create role authenticated nologin");
    await orm.em.execute("create role anonymous nologin");
    await orm.schema.create();
    const em = orm.em.fork();
    const workspace = em.create(Workspace, { name: "Files" });
    const file = em.create(WorkspaceFile, {
      workspace,
      filename: "invoice.pdf",
      status: FileStatus.READY,
      storageKey: "invoice",
      size: 1,
      mimeType: "application/pdf",
    });
    await em.flush();
    expect(workspace.id).toMatch(/^[a-f0-9-]{36}$/);
    expect(file.id).toBe("9007199254740993");
    await em.transactional(async (tx) => {
      tx.create(WorkspaceAttachment, { workspace, file });
    });
    const reference = await em.findOneOrFail(WorkspaceAttachment, {
      workspace: workspace.id,
    });
    expect(
      await em.findOneOrFail(FileUsage, { fileId: file.id }),
    ).toMatchObject({ fileId: file.id, referenceCount: 1 });
    expect(reference.file.id).toBe(file.id);
    expect(reference.id).toBe("9007199254740994");
  } finally {
    await app.close();
  }
});
