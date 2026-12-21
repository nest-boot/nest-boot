import { MikroORM } from "@mikro-orm/pglite";
import { Workspace } from "@nest-boot/auth";

import {
  createFileMapping,
  FileStatus,
  FileUsage,
  WorkspaceFile,
} from "../../src/index.js";

it("keeps a stable schema and reports no usage when no attachments are registered", async () => {
  const orm = await MikroORM.init({
    dbName: "memory://",
    ...createFileMapping([], { user: false }),
  });
  try {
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

    expect(await em.count(FileUsage)).toBe(0);
    expect((await em.fork().findOneOrFail(WorkspaceFile, file.id)).isUsed).toBe(
      false,
    );
  } finally {
    await orm.close(true);
  }
});
