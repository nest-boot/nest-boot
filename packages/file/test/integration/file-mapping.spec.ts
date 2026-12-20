import { MikroORM, ref } from "@mikro-orm/pglite";
import { Workspace } from "@nest-boot/auth";

import {
  createFileMapping,
  FileReference,
  FileStatus,
  WorkspaceFile,
} from "../../src/index.js";

it("keeps a stable schema and rejects references when no owners are registered", async () => {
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

    const reference = new FileReference();
    reference.setOwner(workspace);
    reference.file = ref(file);
    await expect(em.persist(reference).flush()).rejects.toMatchObject({
      code: "23514",
      constraint: "file_reference_owner_type_check",
    });
  } finally {
    await orm.close(true);
  }
});
