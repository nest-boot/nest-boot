import { MikroORM } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import type { MikroORM as PgliteORM } from "@mikro-orm/pglite";
import { AuthModule, Workspace } from "@nest-boot/auth";
import { BaseEntity, DatabaseModule } from "@nest-boot/database";
import { Test } from "@nestjs/testing";

import {
  File,
  FileModule,
  FileStatus,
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

it("allows domain attachment tables to configure their own primaryKey while File keeps UUIDs", async () => {
  let next = 9007199254740992n;
  const app = await Test.createTestingModule({
    imports: [
      FileTestModule,
      AuthModule.forRoot({ features: { workspace: { enabled: true } } }),
      FileModule.forRootAsync({
        useFactory: () => ({
          s3: { bucket: "test" },
        }),
      }),
      DatabaseModule.forFeature({
        entities: [WorkspaceAttachment],
        primaryKey: { type: "bigint", generate: () => String(++next) },
      }),
      FileModule.forFeature([WorkspaceAttachment]),
    ],
  }).compile();
  try {
    const orm = app.get<PgliteORM>(MikroORM);
    await orm.em.execute("create role authenticated nologin");
    await orm.em.execute("create role anonymous nologin");
    await orm.schema.create();
    expect(orm.getMetadata(File).properties.id.columnTypes).toEqual(["uuid"]);
    expect(
      orm.getMetadata(WorkspaceAttachment).properties.id.columnTypes,
    ).toEqual(["bigint"]);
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
    expect(file.id).toMatch(/^[a-f0-9-]{36}$/);
    await em.transactional(async (tx) => {
      tx.create(WorkspaceAttachment, { workspace, file });
    });
    const reference = await em.findOneOrFail(WorkspaceAttachment, {
      workspace: workspace.id,
    });
    expect(await em.count(WorkspaceFile, { id: file.id, used: true })).toBe(1);
    expect(reference.file.id).toBe(file.id);
    expect(reference.id).toBe("9007199254740993");
  } finally {
    await app.close();
  }
});

it.each([File, WorkspaceFile] as const)(
  "rejects custom primaryKey overrides on managed file entity %o",
  async (target) => {
    await expect(
      Test.createTestingModule({
        imports: [
          FileTestModule,
          AuthModule.forRoot({ features: { workspace: { enabled: true } } }),
          FileModule.forRoot({ s3: { bucket: "test" } }),
          WorkspaceFileModule,
          DatabaseModule.forFeature({
            entities: [target],
            primaryKey: { type: "bigint", generate: () => "1" },
          }),
        ],
      }).compile(),
    ).rejects.toThrow(/always uses UUIDv7 primary keys/);
  },
);
