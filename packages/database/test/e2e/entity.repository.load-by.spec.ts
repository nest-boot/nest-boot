import { EntityManager, MikroORM, t } from "@mikro-orm/core";
import { Entity, Property, Unique } from "@mikro-orm/decorators/legacy";
import { PgliteDriver } from "@mikro-orm/pglite";
import {
  BaseEntity,
  DatabaseModule,
  EntityRepository,
  Repository,
} from "@nest-boot/database";
import { RequestContext } from "@nest-boot/request-context";
import { Injectable, Module, NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";

@Entity()
@Unique({ properties: ["code"] })
@Unique({ properties: ["groupName", "code"] })
@Unique({ properties: ["groupName"], where: { code: "G-1" } })
class AccountItem extends BaseEntity {
  @Property({ type: t.uuid, nullable: true })
  externalId?: string;

  @Property({ type: t.text, unique: true })
  email!: string;

  @Property({ type: t.text })
  code!: string;

  @Property({ type: t.text, nullable: true })
  groupName?: string;

  @Unique()
  @Property({ type: t.text, lazy: true })
  secretToken!: string;
}

@Repository(AccountItem)
class AccountItemRepository extends EntityRepository<AccountItem> {}

@Injectable()
class AccountItemService {
  constructor(readonly accountItemRepository: AccountItemRepository) {}
}

@Module({
  imports: [DatabaseModule],
  providers: [AccountItemRepository, AccountItemService],
  exports: [AccountItemService],
})
class AccountItemModule {}

describe("EntityRepository.loadBy integration", () => {
  let app: Awaited<
    ReturnType<ReturnType<typeof Test.createTestingModule>["compile"]>
  >;
  let orm: MikroORM<PgliteDriver>;
  let repository: AccountItemRepository;
  const selects: string[] = [];

  beforeAll(async () => {
    app = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [],
          onQuery(sql) {
            if (/^select/i.test(sql)) {
              selects.push(sql);
            }
            return sql;
          },
        }),
        AccountItemModule,
      ],
    }).compile();

    await app.init();
    orm = app.get(MikroORM);
    await orm.schema.create();
    repository = app.get(AccountItemService).accountItemRepository;

    const em = orm.em.fork();
    em.persist([
      ...[4, 3, 2, 1].map((n) =>
        em.create(AccountItem, {
          id: `01945000-0000-7000-8000-00000000000${n}`,
          email: `group${n}@example.com`,
          code: `G-${n}`,
          groupName: n % 2 ? "odd" : "even",
          secretToken: `T-${n}`,
        }),
      ),
      em.create(AccountItem, {
        id: "01945abc-def0-7000-8000-000000000001",
        externalId: "01945abc-def0-7000-8000-000000000002",
        email: "alice@example.com",
        code: "C-1",
        secretToken: "S-1",
      }),
      em.create(AccountItem, {
        email: "bob@example.com",
        code: "C-2",
        secretToken: "S-2",
      }),
    ]);
    await em.flush();
  });

  afterAll(async () => {
    await app.close();
  });

  it("matches standard UUIDs on primary and scalar fields and preserves text case", async () => {
    const repo = new AccountItemRepository(orm.em.fork(), AccountItem);
    const id = "01945abc-def0-7000-8000-000000000001";
    const externalId = "01945abc-def0-7000-8000-000000000002";
    const [byId, byExternal, byText] = await Promise.all([
      repo.load(id.toUpperCase()),
      repo.loadBy("externalId", externalId.toUpperCase()),
      repo.loadBy("email", "ALICE@example.com"),
    ]);
    expect(byId?.id).toBe(id);
    expect(byExternal?.id).toBe(id);
    expect(byText).toBeNull();
  });

  it("lets the database match alternative UUID spellings alongside batched lookups", async () => {
    const repo = new AccountItemRepository(orm.em.fork(), AccountItem);
    const id = "01945abc-def0-7000-8000-000000000001";
    const externalId = "01945abc-def0-7000-8000-000000000002";
    selects.length = 0;
    const rows = await Promise.all([
      repo.load(id.toUpperCase()),
      repo.loadBy("id", id),
      repo.loadOrFail(id.replaceAll("-", "")),
      repo.loadByOrFail("externalId", `{${externalId.toUpperCase()}}`),
    ]);
    expect(rows.map((row) => row?.id)).toEqual([id, id, id, id]);
    expect(selects).toHaveLength(3);
    expect(selects.some((sql) => /order by .*"id" asc/i.test(sql))).toBe(true);
    expect(
      await repo.load("{ffffffff-ffff-ffff-ffff-ffffffffffff}"),
    ).toBeNull();
  });

  it.each([
    ["email", "group1@example.com", "group2@example.com"],
    ["code", "G-1", "G-2"],
    ["secretToken", "T-1", "T-2"],
  ] as const)(
    "queries unique %s directly for single and batched reads",
    async (field, first, second) => {
      const repo = new AccountItemRepository(orm.em.fork(), AccountItem);
      selects.length = 0;
      const single = await repo.loadByOrFail(field, first);
      const batch = await Promise.all([
        repo.loadByOrFail(field, second),
        repo.loadBy(field, first),
      ]);

      expect(batch[0].code).toBe("G-2");
      expect(batch[1]).toBe(single);
      expect(selects).toHaveLength(2);
      for (const sql of selects) {
        expect(sql).not.toMatch(/distinct on|order by/i);
      }
    },
  );

  it("selects the lowest visible ID per value despite partial and composite unique indexes", async () => {
    const em = orm.em.fork();
    const repo = new AccountItemRepository(em, AccountItem);
    selects.length = 0;
    const results = await Promise.all([
      repo.loadBy("groupName", "odd"),
      repo.loadBy("groupName", "absent"),
      repo.loadByOrFail("groupName", "even"),
      repo.loadByOrFail("groupName", "odd"),
    ]);
    expect(results.map((row) => row?.code ?? null)).toEqual([
      "G-1",
      null,
      "G-2",
      "G-1",
    ]);
    expect(results[0]).toBe(results[3]);
    expect(selects).toHaveLength(1);
    expect(selects[0]).toMatch(/distinct on/i);

    em.addFilter({
      name: "visibility",
      entity: AccountItem,
      cond: { code: { $ne: "G-1" } },
      default: true,
    });
    expect((await repo.loadByOrFail("groupName", "odd")).code).toBe("G-1");
    expect((await repo.loadByOrFail("code", "G-1")).code).toBe("G-1");
    selects.length = 0;
    const batch = await Promise.all(
      ["even", "odd"].map((group) => repo.loadByOrFail("groupName", group)),
    );
    expect(batch.map((row) => row.code)).toEqual(["G-2", "G-1"]);
    expect(selects).toHaveLength(1);
    expect(selects[0]).toMatch(/distinct on/i);
  });

  it("batches matching load options and separates refresh and detached reads", async () => {
    const em = orm.em.fork();
    const repo = new AccountItemRepository(em, AccountItem);
    const managed = await repo.loadByOrFail("code", "G-1");
    const { id } = managed;
    selects.length = 0;
    const [normal, same, detached, sameDetached, refreshed, both] =
      await Promise.all([
        repo.load(id),
        repo.loadBy("id", id, { refresh: false, disableIdentityMap: false }),
        repo.load(id, { disableIdentityMap: true }),
        repo.loadBy("id", id, { disableIdentityMap: true }),
        repo.loadOrFail(id, { refresh: true }),
        repo.loadByOrFail("id", id, {
          refresh: true,
          disableIdentityMap: true,
        }),
      ]);
    expect(selects).toHaveLength(4);
    expect(normal).toBe(managed);
    expect(same).toBe(managed);
    expect(refreshed).toBe(managed);
    expect(detached?.id).toBe(id);
    expect(detached).not.toBe(managed);
    expect(sameDetached).toBe(detached);
    expect(both).not.toBe(detached);
    expect(both).not.toBe(managed);
  });

  it("keeps local edits on detached scalar reads and replaces them on refresh", async () => {
    const em = orm.em.fork();
    const repo = new AccountItemRepository(em, AccountItem);
    const managed = await repo.loadByOrFail("code", "G-1");
    managed.email = "draft@example.com";
    const [odd, even] = await Promise.all([
      repo.loadBy("groupName", "odd", { disableIdentityMap: true }),
      repo.loadBy("groupName", "even", { disableIdentityMap: true }),
    ]);
    expect(odd?.email).toBe("group1@example.com");
    expect(even?.code).toBe("G-2");
    expect(managed.email).toBe("draft@example.com");
    const refreshed = await repo.loadBy("code", "G-1", { refresh: true });
    expect(refreshed).toBe(managed);
    expect(managed.email).toBe("group1@example.com");
  });

  it.each([false, true])(
    "returns the lowest ID for a single value with disableIdentityMap=%s",
    async (disabled) => {
      const previous = orm.config.get("disableIdentityMap");
      orm.config.set("disableIdentityMap", disabled);
      try {
        const repo = new AccountItemRepository(orm.em.fork(), AccountItem);
        selects.length = 0;
        const results = await Promise.all([
          repo.loadBy("groupName", "odd"),
          repo.loadByOrFail("groupName", "odd"),
        ]);
        expect(results.map((row) => row?.code)).toEqual(["G-1", "G-1"]);
        expect(selects).toHaveLength(1);
        expect(selects[0]).not.toMatch(/distinct on/i);
        expect(selects[0]).toMatch(/order by .*id.* asc limit/i);
      } finally {
        orm.config.set("disableIdentityMap", previous);
      }
    },
  );

  it("batches concurrent loadBy lookups within a request and isolates concurrent requests", async () => {
    const runLookup = async (emails: string[], codes: string[]) =>
      await RequestContext.run(
        async (ctx) => {
          const em = orm.em.fork({ useContext: true });
          const find = vi.spyOn(em, "find");
          ctx.set(EntityManager, em);

          const [emailMatches, codeMatches] = await Promise.all([
            Promise.all(
              emails.map((email) => repository.loadBy("email", email)),
            ),
            Promise.all(
              codes.map((code) => repository.loadByOrFail("code", code)),
            ),
          ]);

          return {
            find,
            emails: emailMatches.map((item) => item?.email ?? null),
            codes: codeMatches.map((item) => item.code),
          };
        },
        { type: "test" },
      );

    const [first, second] = await Promise.all([
      runLookup(
        ["alice@example.com", "alice@example.com", "missing@example.com"],
        ["C-1"],
      ),
      runLookup(["bob@example.com"], ["C-2"]),
    ]);

    expect(first.emails).toEqual([
      "alice@example.com",
      "alice@example.com",
      null,
    ]);
    expect(first.codes).toEqual(["C-1"]);
    expect(first.find).toHaveBeenCalledTimes(2);
    expect(second.emails).toEqual(["bob@example.com"]);
    expect(second.codes).toEqual(["C-2"]);
    expect(second.find).toHaveBeenCalledTimes(2);
  });

  it("reflects pending in-transaction changes under FlushMode.AUTO and throws NotFoundException when missing", async () => {
    await RequestContext.run(
      async (ctx) => {
        const em = orm.em.fork({ useContext: true });
        ctx.set(EntityManager, em);

        const created = em.create(AccountItem, {
          email: "pending@example.com",
          code: "C-3",
          secretToken: "S-3",
        });
        em.persist(created);

        const loadedByEmail = await repository.loadByOrFail(
          "email",
          "pending@example.com",
        );
        expect(loadedByEmail.id).toBe(created.id);

        loadedByEmail.email = "renamed@example.com";
        em.persist(loadedByEmail);
        await expect(
          repository.loadBy("email", "pending@example.com"),
        ).resolves.toBeNull();
        await expect(
          repository.loadByOrFail("email", "renamed@example.com"),
        ).resolves.toBe(loadedByEmail);

        em.remove(loadedByEmail);
        await expect(
          repository.loadBy("email", "renamed@example.com"),
        ).resolves.toBeNull();
        await expect(
          repository.loadByOrFail("code", "MISSING-CODE"),
        ).rejects.toBeInstanceOf(NotFoundException);
      },
      { type: "test" },
    );
  });

  it("populates lazy lookup columns in both fresh and preloaded EntityManager contexts", async () => {
    await RequestContext.run(
      async (ctx) => {
        const em = orm.em.fork({ useContext: true });
        ctx.set(EntityManager, em);

        const loaded = await repository.loadByOrFail("secretToken", "S-1");
        expect(loaded.email).toBe("alice@example.com");
        expect(loaded.secretToken).toBe("S-1");
      },
      { type: "test" },
    );

    await RequestContext.run(
      async (ctx) => {
        const em = orm.em.fork({ useContext: true });
        ctx.set(EntityManager, em);

        const preloaded = await repository.loadByOrFail(
          "email",
          "bob@example.com",
        );
        expect(preloaded.secretToken).toBeUndefined();

        const populated = await repository.loadByOrFail("secretToken", "S-2");
        expect(populated).toBe(preloaded);
        expect(populated.secretToken).toBe("S-2");
      },
      { type: "test" },
    );
  });
});
