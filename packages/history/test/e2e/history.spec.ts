import { MikroORM, type Opt, type Ref, t } from "@mikro-orm/core";
import { Entity, ManyToOne, Property } from "@mikro-orm/decorators/legacy";
import { PgliteDriver } from "@mikro-orm/pglite";
import {
  BaseEntity,
  DatabaseModule,
  mixinPosition,
  mixinTenant,
  TenantManyToOne,
} from "@nest-boot/database";
import { Test, type TestingModule } from "@nestjs/testing";
import { version } from "uuid";

import { createHistoryEntity, HistoryModule } from "../../src/index.js";

@Entity()
class Workspace extends BaseEntity {
  @Property({ type: t.text })
  name!: string;
}

@Entity()
class Member extends BaseEntity {
  @Property({ type: t.text })
  name!: string;
}

@Entity()
class Issue extends mixinPosition(
  mixinTenant(BaseEntity, {
    property: { name: "workspace", entity: () => Workspace },
    policy: { variable: "app.workspace.id" },
  }),
) {
  @Property({ type: t.string, fieldName: "summary", length: 240, unique: true })
  title!: string;

  @Property({ type: t.integer, default: 1 })
  priority: Opt<number> = 1;

  @Property({ type: t.text, hidden: true })
  secret!: string;

  @Property({ type: t.json, nullable: true })
  data: Record<string, unknown> | null = null;

  @ManyToOne(() => Member, {
    ref: true,
    nullable: true,
    deleteRule: "set null",
  })
  assignee: Ref<Member> | null = null;

  @TenantManyToOne(() => Issue, {
    tenantFieldName: "workspace_id",
    nullable: true,
  })
  parent: Ref<Issue> | null = null;
}

@Entity()
class IssueHistory extends createHistoryEntity(Issue) {
  @ManyToOne(() => Member, {
    ref: true,
    nullable: true,
    deleteRule: "set null",
    defaultRaw:
      "nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid",
  })
  actor: Ref<Member> | null = null;
}

@Entity()
class TitleHistory extends createHistoryEntity(Issue, { include: ["title"] }) {}

@Entity()
class MemberHistory extends createHistoryEntity(Member) {}

it("rejects a conflicting snapshot key before the first write", async () => {
  const app = Test.createTestingModule({
    imports: [
      DatabaseModule.forRoot({
        driver: PgliteDriver,
        dbName: "memory://",
        entities: [Member],
      }),
      HistoryModule.forFeature([MemberHistory]),
      DatabaseModule.forFeature({
        entities: [MemberHistory],
        primaryKey: { type: "bigint", generate: () => "1" },
      }),
    ],
  });
  await expect(app.compile()).rejects.toThrow(
    /Conflicting primaryKey registrations for MemberHistory/,
  );
});

it.each([
  ["bigint", "9007199254740993"],
  ["text", "member-1"],
] as const)("uses UUIDv7 snapshots for a %s source key", async (type, id) => {
  const app = await Test.createTestingModule({
    imports: [
      DatabaseModule.forRoot({ driver: PgliteDriver, dbName: "memory://" }),
      DatabaseModule.forFeature({
        entities: [Member],
        primaryKey: { type, generate: () => id },
      }),
      HistoryModule.forFeature([MemberHistory]),
    ],
  }).compile();
  try {
    await app.init();
    const orm = app.get<MikroORM<PgliteDriver>>(MikroORM);
    await orm.schema.create();
    const em = orm.em.fork();
    em.create(Member, { name: "Ada" });
    await em.flush();
    em.clear();
    const snapshot = await em.findOneOrFail(MemberHistory, { source: id });
    expect(version(snapshot.id)).toBe(7);
    expect(snapshot.source.id).toBe(id);
  } finally {
    await app.close();
  }
});

describe("HistoryModule", () => {
  let app: TestingModule;
  let orm: MikroORM<PgliteDriver>;
  beforeAll(async () => {
    app = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [Workspace, Member, Issue],
        }),
        HistoryModule.forFeature([IssueHistory]),
        HistoryModule.forFeature([MemberHistory, TitleHistory]),
      ],
    }).compile();
    await app.init();
    orm = app.get(MikroORM);
    await orm.em.execute("create role authenticated nologin");
    await orm.schema.create();
    await orm.em.execute(
      "grant select, insert, update, delete on all tables in schema public to authenticated",
    );
  });
  afterAll(async () => {
    await app?.close();
  });

  it("indexes the latest snapshot lookup by tenant when present", async () => {
    const indexes = await orm.em.execute<
      { tablename: string; indexdef: string }[]
    >(
      "select tablename, indexdef from pg_indexes where tablename in ('issue_history', 'title_history', 'member_history')",
    );
    for (const table of ["issue_history", "title_history", "member_history"]) {
      const tenant = table === "member_history" ? "" : "workspace_id, ";
      expect(indexes).toContainEqual({
        tablename: table,
        indexdef: expect.stringContaining(
          `(${tenant}source_id, created_at DESC, id DESC)`,
        ),
      });
    }
  });

  it("captures persisted fields, including partially loaded updates and historical relation IDs", async () => {
    const em = orm.em.fork();
    const workspace = em.create(Workspace, { name: "A" });
    const member = em.create(Member, { name: "Ada" });
    const issue = em.create(Issue, {
      workspace,
      title: "First",
      position: "a",
      secret: "s",
      priority: 1,
      data: null,
      assignee: member,
    });
    await em.flush();
    expect(await em.count(MemberHistory, { source: member })).toBe(1);
    issue.priority = 2;
    issue.secret = "edited";
    await em.flush();
    issue.secret = "private";
    await em.flush();
    em.clear();
    const partial = await em.findOneOrFail(Issue, issue.id, {
      fields: ["title"],
    });
    partial.title = "Updated";
    await em.flush();
    await em.nativeDelete(Member, member.id);
    em.clear();
    const snapshots = await em.find(
      IssueHistory,
      { workspace: workspace.id, source: issue.id },
      { orderBy: { createdAt: "asc", id: "asc" } },
    );
    expect(
      snapshots.map((v) => [v.title, v.priority, v.assignee?.id, v.position]),
    ).toEqual([
      ["First", 1, member.id, "a"],
      ["First", 2, member.id, "a"],
      ["Updated", 2, member.id, "a"],
    ]);
    const titles = await em.find(
      TitleHistory,
      { source: issue.id },
      { orderBy: { createdAt: "asc", id: "asc" } },
    );
    expect(titles.map((row) => row.title)).toEqual(["First", "Updated"]);
    expect(titles[0]).not.toHaveProperty("priority");
    expect(snapshots[0].source.id).toBe(issue.id);
    expect(snapshots[0].workspace.id).toBe(workspace.id);
    expect(snapshots[0].actor).toBeNull();
    expect(snapshots[0]).not.toHaveProperty("secret");
    expect(snapshots[0]).not.toHaveProperty("version");
    expect(snapshots[0].changedFields.toSorted()).toEqual([
      "assignee",
      "data",
      "parent",
      "position",
      "priority",
      "title",
    ]);
    expect(snapshots[1].changedFields).toEqual(["priority"]);
    expect(snapshots[2].changedFields).toEqual(["title"]);
    Object.assign(snapshots[0], { title: "Accidental rewrite" });
    await em.flush();
    em.clear();
    expect((await em.findOneOrFail(IssueHistory, snapshots[0].id)).title).toBe(
      "First",
    );
    expect(await em.count(MemberHistory, {})).toBe(0);
    await em.nativeDelete(Issue, issue.id);
    expect(await em.count(IssueHistory, { source: issue.id })).toBe(0);
  });

  it("attributes only the current update after a foreign key action and a native write", async () => {
    const em = orm.em.fork();
    const workspace = em.create(Workspace, { name: "Attribution" });
    const member = em.create(Member, { name: "Former assignee" });
    const issue = em.create(Issue, {
      workspace,
      title: "Before cleanup",
      position: "a",
      secret: "hidden",
      data: { removed: true },
      assignee: member,
    });
    await em.flush();
    await em.nativeDelete(Member, member.id);
    await em.nativeUpdate(Issue, issue.id, { data: {} });
    em.clear();
    const partial = await em.findOneOrFail(Issue, issue.id, {
      fields: ["title", "secret"],
    });
    const execute = vi.spyOn(em, "execute");
    try {
      partial.secret = "still hidden";
      await em.flush();
      expect(execute).not.toHaveBeenCalled();
      partial.title = "After cleanup";
      await em.flush();
      // One insert-select each for IssueHistory and TitleHistory.
      expect(execute).toHaveBeenCalledTimes(2);
    } finally {
      execute.mockRestore();
    }
    expect(await em.count(IssueHistory, { source: issue.id })).toBe(2);
    const latest = await em.findOneOrFail(IssueHistory, {
      source: issue.id,
      title: partial.title,
    });
    expect(latest.changedFields).toEqual(["title"]);
    expect(latest.assignee).toBeNull();
    expect(latest.data).toEqual({});
  });

  it("uses the update payload even when a pre-existing row has no snapshot", async () => {
    const em = orm.em.fork();
    const workspace = em.create(Workspace, { name: "Existing" });
    await em.flush();
    const id = await em.insert(Issue, {
      id: crypto.randomUUID(),
      workspace,
      title: "Existing issue",
      position: "a",
      priority: 1,
      secret: "hidden",
      data: { field: true },
    });
    const issue = await em.findOneOrFail(Issue, id);
    issue.data = null;
    issue.priority = 0;
    await em.flush();
    const snapshot = await em.findOneOrFail(IssueHistory, { source: id });
    expect(snapshot.changedFields.toSorted()).toEqual(["data", "priority"]);
    expect(snapshot.title).toBe("Existing issue");
    expect(await em.count(TitleHistory, { source: id })).toBe(0);
  });

  it("orders snapshots by ID when creation times match", async () => {
    const em = orm.em.fork();
    const workspace = em.create(Workspace, { name: "Tied timestamps" });
    const issue = em.create(Issue, {
      workspace,
      title: "Tied",
      position: "c",
      priority: 1,
      secret: "private",
      data: null,
    });
    await em.flush();
    issue.priority = 2;
    await em.flush();
    await em.execute(
      "update issue_history set created_at = '2020-01-01T00:00:00Z' where workspace_id = ? and source_id = ?",
      [workspace.id, issue.id],
    );
    issue.title = "After tie";
    await em.flush();
    const snapshots = await em.find(
      IssueHistory,
      { workspace: workspace.id, source: issue.id },
      { orderBy: { createdAt: "desc", id: "desc" } },
    );
    expect(snapshots.map((row) => row.priority)).toEqual([2, 2, 1]);
    expect(snapshots[1].createdAt).toEqual(snapshots[2].createdAt);
    expect(snapshots[0].changedFields).toEqual(["title"]);
  });

  it("applies the source RLS session and enforces the composite key even for privileged writes", async () => {
    const admin = orm.em.fork();
    const a = admin.create(Workspace, { name: "First" });
    const b = admin.create(Workspace, { name: "Second" });
    await admin.flush();
    const scoped = (id: string) =>
      orm.em.fork({
        session: {
          role: "authenticated",
          variables: { "app.workspace.id": id },
        },
      });
    const em = scoped(a.id);
    const issue = em.create(Issue, {
      title: "Visible",
      position: "b",
      priority: 1,
      secret: "ignore",
      data: { flag: true },
    });
    await em.flush();
    expect(await scoped(b.id).count(IssueHistory, {})).toBe(0);
    expect(await scoped(b.id).count(TitleHistory, {})).toBe(0);
    expect(await scoped(a.id).count(TitleHistory, {})).toBe(1);
    expect(await scoped("").count(IssueHistory, {})).toBe(0);
    expect(await scoped(a.id).count(IssueHistory, {})).toBe(1);
    await expect(
      admin.execute(
        "update issue_history set workspace_id = ? where source_id = ?",
        [b.id, issue.id],
      ),
    ).rejects.toThrow(/foreign key/i);
    issue.data = { flag: false };
    await em.flush();
    const latest = await scoped(a.id).findOneOrFail(
      IssueHistory,
      { workspace: a.id, source: issue.id },
      { orderBy: { createdAt: "desc", id: "desc" } },
    );
    expect(latest.changedFields).toEqual(["data"]);
    expect(latest.data).toEqual({ flag: false });
  });

  it("records the session actor and snapshot creation time for each snapshot", async () => {
    const admin = orm.em.fork();
    const workspace = admin.create(Workspace, { name: "Audit" });
    const first = admin.create(Member, { name: "First editor" });
    const second = admin.create(Member, { name: "Second editor" });
    await admin.flush();
    const scoped = (memberId: string) =>
      orm.em.fork({
        session: {
          role: "authenticated",
          variables: {
            "app.workspace.id": workspace.id,
            "app.auth.workspace_member.id": memberId,
          },
        },
      });
    const em = scoped(first.id);
    const issue = em.create(Issue, {
      title: "Initial",
      position: "a",
      priority: 1,
      data: null,
      secret: "private",
    });
    await em.flush();
    const editor = scoped(second.id);
    const current = await editor.findOneOrFail(Issue, issue.id);
    current.title = "Revised";
    await editor.flush();
    const system = scoped("");
    const latest = await system.findOneOrFail(Issue, issue.id);
    latest.priority = 3;
    await system.flush();
    const snapshots = await system.find(
      IssueHistory,
      { workspace: workspace.id, source: issue.id },
      { orderBy: { createdAt: "asc", id: "asc" } },
    );
    expect(snapshots.map((v) => v.actor?.id ?? null)).toEqual([
      first.id,
      second.id,
      null,
    ]);
    for (const snapshot of snapshots) {
      expect(snapshot.createdAt).toBeInstanceOf(Date);
      expect(snapshot).not.toHaveProperty("changedAt");
    }
    expect(snapshots[1].changedFields).toEqual(["title"]);
    const originalTime = snapshots[0].createdAt;
    await admin.nativeDelete(Member, first.id);
    const retained = await scoped("").findOneOrFail(
      IssueHistory,
      snapshots[0].id,
    );
    expect(retained.actor).toBeNull();
    expect(retained.createdAt).toEqual(originalTime);
  });

  it("aborts a normal flush if creating history fails", async () => {
    const em = orm.em.fork({
      session: {
        variables: {
          "app.auth.workspace_member.id":
            "00000000-0000-4000-8000-000000000001",
        },
      },
    });
    const workspace = em.create(Workspace, { name: "Fail" });
    em.create(Issue, {
      workspace,
      title: "Failed insert",
      position: "c",
      priority: 1,
      data: null,
      secret: "private",
    });
    await expect(em.flush()).rejects.toThrow(/foreign key/i);
    expect(await orm.em.fork().count(Issue, { title: "Failed insert" })).toBe(
      0,
    );
  });

  it("rolls back both the source and its snapshot", async () => {
    const em = orm.em.fork();
    const member = em.create(Member, { name: "Original" });
    await em.flush();
    await expect(
      em.transactional(async (tx) => {
        const managed = await tx.findOneOrFail(Member, member.id);
        managed.name = "Temporary";
        await tx.flush();
        expect(await tx.count(MemberHistory, { source: member.id })).toBe(2);
        throw new Error("abort");
      }),
    ).rejects.toThrow("abort");
    em.clear();
    expect((await em.findOneOrFail(Member, member.id)).name).toBe("Original");
    expect(await em.count(MemberHistory, { source: member.id })).toBe(1);
  });
});
