import { randomUUID } from "node:crypto";

import { MikroORM, type Opt, type Ref, t } from "@mikro-orm/core";
import {
  Entity,
  ManyToOne,
  PrimaryKey,
  Property,
  Unique,
} from "@mikro-orm/decorators/legacy";
import { MikroORM as PgliteORM, PgliteDriver } from "@mikro-orm/pglite";
import {
  mixinWorkspace,
  User,
  Workspace,
  WorkspaceManyToOne,
} from "@nest-boot/auth";
import { BaseEntity, DatabaseModule } from "@nest-boot/database";
import { Test } from "@nestjs/testing";

import {
  createFileMapping,
  FileStatus,
  mixinUserFile,
  mixinWorkspaceFile,
  UserFile,
  WorkspaceFile,
} from "../../src/index.js";

const bigintId = "9007199254740993";

@Entity()
class Memo extends mixinWorkspace(BaseEntity) {
  @Property({ type: t.text })
  title: Opt<string> = "Draft";
}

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
class Invoice extends mixinWorkspace(BaseEntity) {
  @PrimaryKey({
    type: new t.bigint("string"),
    autoincrement: false,
    onCreate: () => bigintId,
  })
  declare id: Opt<string>;
}

@Entity()
class AttachmentOwner extends mixinWorkspace(BaseEntity) {
  @PrimaryKey({ type: t.text, onCreate: () => "MixedCase" })
  declare id: Opt<string>;
}

@Entity()
class InvoiceFile extends mixinWorkspaceFile(BaseEntity) {
  @WorkspaceManyToOne(() => Invoice, { deleteRule: "cascade" })
  invoice!: Ref<Invoice>;

  @Property({ type: t.text })
  caption: Opt<string> = "";
}

@Entity()
class MemoFiles extends mixinWorkspaceFile(BaseEntity) {
  @WorkspaceManyToOne(() => Memo, { deleteRule: "cascade" })
  memo!: Ref<Memo>;
}
@Entity()
class AttachmentOwnerFiles extends mixinWorkspaceFile(BaseEntity) {
  @WorkspaceManyToOne(() => AttachmentOwner, { deleteRule: "cascade" })
  attachmentOwner!: Ref<AttachmentOwner>;
}
@Entity()
class NoteFiles extends mixinWorkspaceFile(BaseEntity) {
  @ManyToOne(() => Note, {
    ref: true,
    deleteRule: "cascade",
    joinColumns: ["note_id", "workspace_id"],
    referencedColumnNames: ["note_id", "workspace_id"],
  })
  note!: Ref<Note>;
}
@Entity()
class ReceiptFiles extends mixinWorkspaceFile(BaseEntity) {
  @ManyToOne(() => Receipt, {
    ref: true,
    deleteRule: "cascade",
    joinColumns: ["receipt_id", "workspace_id"],
    referencedColumnNames: ["ReceiptId", "workspace_id"],
  })
  receipt!: Ref<Receipt>;
}
@Entity()
class TicketFiles extends mixinWorkspaceFile(BaseEntity) {
  @ManyToOne(() => Ticket, {
    ref: true,
    deleteRule: "cascade",
    joinColumns: ["ticket_id", "workspace_id"],
    referencedColumnNames: ["order", "workspace_id"],
  })
  ticket!: Ref<Ticket>;
}

it("keeps native owner keys and cascades only the matching owner on hard delete", async () => {
  const app = await Test.createTestingModule({
    imports: [
      DatabaseModule.forRoot({ driver: PgliteDriver, dbName: "memory://" }),
      DatabaseModule.forFeature(
        createFileMapping([MemoFiles, AttachmentOwnerFiles, InvoiceFile], {
          user: false,
        }),
      ),
      DatabaseModule.forFeature({ entities: [Invoice, AttachmentOwner] }),
    ],
  }).compile();
  try {
    await app.init();
    const orm = app.get<PgliteORM>(MikroORM);
    const em = orm.em.fork();
    await em.execute("create role authenticated nologin");
    await em.execute("create role anonymous nologin");
    await orm.schema.create();
    expect(await orm.schema.getUpdateSchemaSQL({ wrap: false })).toBe("");
    await em.execute(
      "grant select, insert, update, delete on all tables in schema public to authenticated",
    );
    expect(
      await em.execute(
        "select reloptions::text as opts from pg_class where relname='file_usage'",
      ),
    ).toEqual([]);
    expect(
      await em.execute(`select column_name, data_type from information_schema.columns
      where table_schema='public' and ((table_name='invoice_file' and column_name='invoice_id')
      or (table_name='memo_files' and column_name='memo_id')
      or (table_name='attachment_owner_files' and column_name='attachment_owner_id')
      or table_name='file_reference') order by column_name`),
    ).toEqual([
      { column_name: "attachment_owner_id", data_type: "text" },
      { column_name: "invoice_id", data_type: "bigint" },
      { column_name: "memo_id", data_type: "uuid" },
    ]);
    const workspace = em.create(Workspace, { name: "Owners" });
    const other = em.create(Workspace, { name: "Other" });
    const memo = em.create(Memo, { workspace });
    const invoice = em.create(Invoice, { workspace });
    const text = em.create(AttachmentOwner, { workspace });
    const sameId = em.create(AttachmentOwner, { workspace, id: bigintId });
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
      tx.create(MemoFiles, { workspace, memo, file });
      tx.create(InvoiceFile, { workspace, invoice, file });
      tx.create(AttachmentOwnerFiles, {
        workspace,
        attachmentOwner: text,
        file,
      });
      tx.create(AttachmentOwnerFiles, {
        workspace,
        attachmentOwner: sameId,
        file,
      });
    });
    const link = await em.findOneOrFail(InvoiceFile, {
      invoice: { id: bigintId },
    });
    expect(link).toBeInstanceOf(BaseEntity);
    expect(link.id).not.toBe(bigintId);
    expect(link.createdAt).toBeInstanceOf(Date);
    link.caption = "annual report";
    await em.flush();
    expect((await em.fork().findOneOrFail(InvoiceFile, link.id)).caption).toBe(
      "annual report",
    );
    const used = () => em.count(WorkspaceFile, { id: file.id, used: true });
    expect(await used()).toBe(1);
    await scoped.transactional(async (tx) => {
      expect(await tx.count(WorkspaceFile, { used: true })).toBe(1);
      await tx.execute("select set_config('app.auth.workspace.id', ?, true)", [
        other.id,
      ]);
      expect(await tx.count(WorkspaceFile, { used: true })).toBe(0);
    });
    await em.nativeDelete(Invoice, bigintId);
    expect(await em.count(InvoiceFile)).toBe(0);
    expect(await used()).toBe(1);
    await em.nativeDelete(AttachmentOwner, bigintId);
    expect(await em.count(AttachmentOwnerFiles)).toBe(1);
    expect(await used()).toBe(1);
    await em.nativeDelete(Workspace, workspace.id);
    expect(await em.count(MemoFiles)).toBe(0);
    expect(await em.count(AttachmentOwnerFiles)).toBe(0);
  } finally {
    await app.close();
  }
});

it("checks mapped owner keys and scope without installing polymorphic triggers", async () => {
  const orm = await PgliteORM.init({
    dbName: "memory://",
    ...createFileMapping([MemoFiles, NoteFiles, ReceiptFiles, TicketFiles], {
      user: false,
    }),
  });
  try {
    const em = orm.em.fork();
    await em.execute("create role authenticated nologin");
    await em.execute("create role anonymous nologin");
    await orm.schema.create();
    expect(await orm.schema.getUpdateSchemaSQL({ wrap: false })).toBe("");
    expect(
      await em.execute(`select trigger_name from information_schema.triggers
      where trigger_name in ('restrict_file_owner_key_update','delete_file_references','check_file_owner','detach_file')`),
    ).toEqual([]);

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
    em.create(ReceiptFiles, { workspace, receipt, file });
    em.create(TicketFiles, { workspace, ticket, file });
    await em.flush();
    const used = () => em.count(WorkspaceFile, { id: file.id, used: true });
    expect(await used()).toBe(1);
    await expect(
      em.execute('update receipt set "ReceiptId" = ?', [randomUUID()]),
    ).rejects.toMatchObject({ code: "23503" });
    await expect(
      em.execute("update ticket set workspace_id = ?", [other.id]),
    ).rejects.toMatchObject({ code: "23503" });
    await em.nativeDelete(Receipt, receipt.id);
    expect(await used()).toBe(1);
    await em.nativeDelete(Ticket, ticket.id);
    expect(await used()).toBe(0);
  } finally {
    await orm.close(true);
  }
});

it("protects the mapped user column while references exist", async () => {
  @Entity()
  @Unique({ properties: ["user", "id"] })
  class Avatar extends BaseEntity {
    @ManyToOne(() => User, { ref: true, fieldName: "member_id" })
    user!: Ref<User>;
  }
  @Entity()
  class AvatarFile extends mixinUserFile(BaseEntity) {
    @ManyToOne(() => Avatar, {
      ref: true,
      deleteRule: "cascade",
      joinColumns: ["avatar_id", "user_id"],
      referencedColumnNames: ["id", "member_id"],
    })
    avatar!: Ref<Avatar>;
  }
  @Entity()
  class ProfileFile extends mixinUserFile(BaseEntity) {}
  const orm = await PgliteORM.init({
    dbName: "memory://",
    ...createFileMapping([AvatarFile, ProfileFile], { workspace: false }),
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
    const link = em.create(AvatarFile, { user, avatar, file });
    await em.flush();
    const move = async () => {
      const writer = em.fork();
      const current = await writer.findOneOrFail(Avatar, avatar.id);
      writer.assign(current, { user: other });
      await writer.flush();
    };
    await expect(move()).rejects.toMatchObject({ code: "23503" });
    const extra = em.create(Avatar, { user });
    em.create(AvatarFile, { user, avatar: extra, file });
    await em.remove(link).flush();
    await move();
    expect(await em.count(Avatar, { user: other.id })).toBe(1);
  } finally {
    await orm.close(true);
  }
});
