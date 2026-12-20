import { randomUUID } from "node:crypto";

import { MikroORM, type Opt, type Ref, t } from "@mikro-orm/core";
import { Entity, ManyToOne, PrimaryKey } from "@mikro-orm/decorators/legacy";
import { MikroORM as PgliteORM, PgliteDriver } from "@mikro-orm/pglite";
import { mixinWorkspace, User, Workspace } from "@nest-boot/auth";
import { BaseEntity, DatabaseModule } from "@nest-boot/database";
import { Test } from "@nestjs/testing";

import {
  createFileMapping,
  FileReference,
  FileStatus,
  replaceFileReferences,
  UserFile,
  WorkspaceFile,
} from "../../src/index.js";

const legacyId = "9007199254740993";

@Entity()
class Memo extends mixinWorkspace(BaseEntity) {}

@Entity()
class Note extends mixinWorkspace(BaseEntity) {
  @PrimaryKey({
    type: t.uuid,
    fieldName: "note_id",
    onCreate: () => randomUUID(),
  })
  declare id: Opt<string>;
}

@Entity()
class Receipt extends mixinWorkspace(BaseEntity) {
  @PrimaryKey({
    type: t.uuid,
    fieldName: "ReceiptId",
    onCreate: () => randomUUID(),
  })
  declare id: Opt<string>;
}

@Entity()
class Ticket extends mixinWorkspace(BaseEntity) {
  @PrimaryKey({
    type: t.uuid,
    fieldName: "order",
    onCreate: () => randomUUID(),
  })
  declare id: Opt<string>;
}

@Entity()
class Invoice extends mixinWorkspace(BaseEntity) {}

@Entity()
class AttachmentOwner extends mixinWorkspace(BaseEntity) {}

it("shares a text owner key across types and cascades only the matching owner on hard delete", async () => {
  const app = await Test.createTestingModule({
    imports: [
      DatabaseModule.forRoot({ driver: PgliteDriver, dbName: "memory://" }),
      DatabaseModule.forFeature(
        createFileMapping([Memo, Invoice, AttachmentOwner], {
          user: false,
        }),
      ),
      DatabaseModule.forFeature({
        entities: [Invoice],
        primaryKey: { type: "bigint", generate: () => legacyId },
      }),
      DatabaseModule.forFeature({
        entities: [AttachmentOwner],
        primaryKey: { type: "text", generate: () => "MixedCase" },
      }),
    ],
  }).compile();
  const orm = app.get<PgliteORM>(MikroORM);
  try {
    const em = orm.em.fork();
    await em.execute("create role authenticated nologin");
    await em.execute("create role anonymous nologin");
    await orm.schema.create();
    expect(await orm.schema.getUpdateSchemaSQL({ wrap: false })).toBe("");
    await em.execute(
      "grant select, insert, update, delete on all tables in schema public to authenticated",
    );
    expect(
      await em.execute(`select column_name, data_type from information_schema.columns
      where table_schema = 'public' and table_name = 'file_reference' and column_name like 'owner%' order by column_name`),
    ).toEqual([
      { column_name: "owner_id", data_type: "text" },
      { column_name: "owner_type", data_type: "text" },
    ]);
    const workspace = em.create(Workspace, { name: "Owners" });
    const other = em.create(Workspace, { name: "Other" });
    const memo = em.create(Memo, { workspace });
    const invoice = em.create(Invoice, { workspace });
    const text = em.create(AttachmentOwner, { workspace });
    const sameId = em.create(AttachmentOwner, { workspace, id: legacyId });
    const file = em.create(WorkspaceFile, {
      workspace,
      filename: "report",
      storageKey: "report",
      mimeType: "text/plain",
      size: 10,
      status: FileStatus.READY,
    });
    await em.flush();
    const scoped = em.fork({
      session: {
        role: "authenticated",
        variables: { "app.auth.workspace.id": workspace.id },
      },
    });
    await scoped.transactional(async (tx) => {
      for (const owner of [memo, invoice, text, sameId]) {
        await replaceFileReferences(tx, owner, [file.id]);
      }
    });
    expect(await em.count(FileReference)).toBe(4);
    expect(await em.count(FileReference, { ownerId: legacyId })).toBe(2);
    expect(await em.count(FileReference, { ownerId: "MixedCase" })).toBe(1);
    await expect(
      em.execute(
        "update file_reference set owner_id=? where owner_type='invoice'",
        ["0" + legacyId],
      ),
    ).rejects.toThrow(/owner does not exist/);
    await scoped.execute(
      "update invoice set id=id, workspace_id=workspace_id where id=?",
      [invoice.id],
    );
    await expect(
      em.execute("update invoice set workspace_id=? where id=?", [
        other.id,
        invoice.id,
      ]),
    ).rejects.toMatchObject({ code: "23503" });
    await expect(
      scoped.execute("update attachment_owner set id = ? where id = ?", [
        "mixedcase",
        text.id,
      ]),
    ).rejects.toMatchObject({ code: "23503" });
    await expect(
      scoped.execute("update invoice set id=id+1 where id=?", [invoice.id]),
    ).rejects.toThrow(/referenced/i);
    await scoped.execute("delete from invoice where id=?", [invoice.id]);
    expect(await em.count(FileReference, { ownerId: legacyId })).toBe(1);
    expect(await em.count(FileReference, { ownerType: "invoice" })).toBe(0);
    await expect(
      em.execute(
        "insert into file_reference(id, owner_type, owner_id, workspace_id, file_id) values (?,'invoice',?,?,?)",
        [randomUUID(), legacyId, workspace.id, file.id],
      ),
    ).rejects.toThrow(/owner does not exist/);
    await em.remove([memo, text, sameId]).flush();
    expect(await em.count(FileReference)).toBe(0);
    expect(await em.count(WorkspaceFile)).toBe(1);
  } finally {
    await app.close();
  }
});

it("round-trips owner key guards for conventional, quoted and keyword column names", async () => {
  const orm = await PgliteORM.init({
    dbName: "memory://",
    ...createFileMapping([Memo, Note, Receipt, Ticket], { user: false }),
  });
  try {
    const em = orm.em.fork();
    await em.execute("create role authenticated nologin");
    await em.execute("create role anonymous nologin");
    await orm.schema.create();
    expect(await orm.schema.getUpdateSchemaSQL({ wrap: false })).toBe("");
    const conditions = await em.execute<
      { owner: string; condition: string | null }[]
    >(`
      select event_object_table as owner, action_condition as condition
      from information_schema.triggers where trigger_name = 'restrict_file_owner_key_update'
      order by event_object_table`);
    expect(conditions).toEqual([
      {
        owner: "memo",
        condition:
          "((new.id IS DISTINCT FROM old.id) OR (new.workspace_id IS DISTINCT FROM old.workspace_id))",
      },
      {
        owner: "note",
        condition:
          "((new.note_id IS DISTINCT FROM old.note_id) OR (new.workspace_id IS DISTINCT FROM old.workspace_id))",
      },
      {
        owner: "receipt",
        condition:
          '((new."ReceiptId" IS DISTINCT FROM old."ReceiptId") OR (new.workspace_id IS DISTINCT FROM old.workspace_id))',
      },
      { owner: "ticket", condition: null },
    ]);

    const workspace = em.create(Workspace, { name: "Mapped keys" });
    const other = em.create(Workspace, { name: "Other" });
    const receipt = em.create(Receipt, { workspace });
    const ticket = em.create(Ticket, { workspace });
    const file = em.create(WorkspaceFile, {
      workspace,
      filename: "receipt",
      status: FileStatus.READY,
    });
    await em.flush();
    await replaceFileReferences(em, receipt, [file.id]);
    await replaceFileReferences(em, ticket, [file.id]);
    await em.flush();
    await expect(
      em.execute('update receipt set "ReceiptId" = ?', [randomUUID()]),
    ).rejects.toMatchObject({ code: "23503" });
    await em.execute('update ticket set "order" = "order"');
    await expect(
      em.execute('update ticket set "order" = ?', [randomUUID()]),
    ).rejects.toMatchObject({ code: "23503" });

    await expect(
      em.execute("update ticket set workspace_id = ?", [other.id]),
    ).rejects.toMatchObject({ code: "23503" });
    await replaceFileReferences(em, receipt, []);
    await em.flush();
    await em.execute("update receipt set workspace_id = ?", [other.id]);
    const updated = randomUUID();
    await em.execute(
      'update receipt set "ReceiptId" = ? where "ReceiptId" = ?',
      [updated, receipt.id],
    );
    expect(await em.count(Receipt, { id: updated })).toBe(1);
  } finally {
    await orm.close(true);
  }
});

it("protects the mapped user column while references exist", async () => {
  @Entity()
  class Avatar extends BaseEntity {
    @ManyToOne(() => User, { ref: true, fieldName: "member_id" })
    user!: Ref<User>;
  }
  const orm = await PgliteORM.init({
    dbName: "memory://",
    ...createFileMapping([Avatar, User], { workspace: false }),
  });
  try {
    const em = orm.em.fork();
    await em.execute("create role authenticated nologin");
    await em.execute("create role anonymous nologin");
    await orm.schema.create();
    expect(await orm.schema.getUpdateSchemaSQL({ wrap: false })).toBe("");
    const user = em.create(User, {
      name: "A",
      email: "a@example.test",
      emailVerified: true,
    });
    const other = em.create(User, {
      name: "B",
      email: "b@example.test",
      emailVerified: true,
    });
    const avatar = em.create(Avatar, { user });
    const file = em.create(UserFile, {
      user,
      filename: "avatar",
      status: FileStatus.READY,
    });
    await replaceFileReferences(em, avatar, [file.id]);
    await em.flush();
    const move = () =>
      em.execute("update avatar set member_id = ? where id = ?", [
        other.id,
        avatar.id,
      ]);
    await expect(move()).rejects.toMatchObject({ code: "23503" });
    await replaceFileReferences(em, avatar, []);
    await em.flush();
    await move();
    expect(await em.count(Avatar, { user: other.id })).toBe(1);
  } finally {
    await orm.close(true);
  }
});
