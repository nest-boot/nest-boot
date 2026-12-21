import { Entity } from "@mikro-orm/decorators/legacy";
import { MikroORM } from "@mikro-orm/pglite";
import { Workspace } from "@nest-boot/auth";
import { BaseEntity } from "@nest-boot/database";

import {
  createFileMapping,
  FileStatus,
  mixinWorkspaceFile,
  WorkspaceFile,
} from "../../src/index.js";
import { testRepositories } from "../fixtures/repositories.fixture.js";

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
    await orm.close(true);
  }
});

@Entity()
class DocumentAttachment extends mixinWorkspaceFile(BaseEntity) {}

it("loads usage only on demand and batches file IDs without caching stale results", async () => {
  const queries: string[] = [];
  const orm = await MikroORM.init({
    dbName: "memory://",
    ...createFileMapping([DocumentAttachment], { user: false }),
    debug: ["query"],
    logger: (message) => queries.push(message),
  });
  try {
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
      session: {
        role: "authenticated",
        variables: { "app.auth.workspace.id": workspace.id },
      },
    });
    const repository = testRepositories(reader).file;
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
  } finally {
    await orm.close(true);
  }
});
