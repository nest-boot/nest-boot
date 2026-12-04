import { EntityManager, MikroORM, t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { PgliteDriver } from "@mikro-orm/pglite";
import { RequestContext } from "@nest-boot/request-context";
import { Injectable, Module, NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";

import { DatabaseModule } from "../../src/database.module.js";
import { Repository } from "../../src/decorators/repository.decorator.js";
import { BaseEntity } from "../../src/entities/base.entity.js";
import { EntityRepository } from "../../src/repositories/entity.repository.js";
import { mixinLoadBy } from "../../src/utils/mixin-load-by.util.js";

@Entity()
class AccountItem extends BaseEntity {
  @Property({ type: t.text, unique: true })
  email!: string;

  @Property({ type: t.text, unique: true })
  code!: string;

  @Property({ type: t.text, unique: true, lazy: true })
  secretToken!: string;
}

@Repository(AccountItem)
class AccountItemRepository extends mixinLoadBy(
  mixinLoadBy(mixinLoadBy(EntityRepository<AccountItem>, "email"), "code"),
  "secretToken",
) {}

@Injectable()
class AccountItemService {
  constructor(readonly accountItemRepository: AccountItemRepository) {}
}

@Module({
  imports: [
    DatabaseModule.forFeature({
      repositories: [AccountItemRepository],
    }),
  ],
  providers: [AccountItemService],
  exports: [AccountItemService],
})
class AccountItemModule {}

describe("mixinLoadBy integration", () => {
  let app: Awaited<
    ReturnType<ReturnType<typeof Test.createTestingModule>["compile"]>
  >;
  let orm: MikroORM;
  let repository: AccountItemRepository;

  beforeAll(async () => {
    app = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
          entities: [],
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
      em.create(AccountItem, {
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

  it("batches concurrent loadBy{Property} lookups within a request and isolates concurrent requests", async () => {
    const runLookup = async (emails: string[], codes: string[]) =>
      await RequestContext.run(
        new RequestContext({ type: "test" }),
        async (ctx) => {
          const em = orm.em.fork({ useContext: true });
          const find = vi.spyOn(em, "find");
          ctx.set(EntityManager, em);

          const [emailMatches, codeMatches] = await Promise.all([
            Promise.all(emails.map((email) => repository.loadByEmail(email))),
            Promise.all(codes.map((code) => repository.loadByCodeOrFail(code))),
          ]);

          return {
            find,
            emails: emailMatches.map((item) => item?.email ?? null),
            codes: codeMatches.map((item) => item.code),
          };
        },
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
      new RequestContext({ type: "test" }),
      async (ctx) => {
        const em = orm.em.fork({ useContext: true });
        ctx.set(EntityManager, em);

        const created = em.create(AccountItem, {
          email: "pending@example.com",
          code: "C-3",
          secretToken: "S-3",
        });
        em.persist(created);

        const loadedByEmail = await repository.loadByEmailOrFail(
          "pending@example.com",
        );
        expect(loadedByEmail.id).toBe(created.id);

        loadedByEmail.email = "renamed@example.com";
        em.persist(loadedByEmail);
        await expect(
          repository.loadByEmail("pending@example.com"),
        ).resolves.toBeNull();
        await expect(
          repository.loadByEmailOrFail("renamed@example.com"),
        ).resolves.toBe(loadedByEmail);

        em.remove(loadedByEmail);
        await expect(
          repository.loadByEmail("renamed@example.com"),
        ).resolves.toBeNull();
        await expect(
          repository.loadByCodeOrFail("MISSING-CODE"),
        ).rejects.toBeInstanceOf(NotFoundException);
      },
    );
  });

  it("populates lazy lookup columns in both fresh and preloaded EntityManager contexts", async () => {
    await RequestContext.run(
      new RequestContext({ type: "test" }),
      async (ctx) => {
        const em = orm.em.fork({ useContext: true });
        ctx.set(EntityManager, em);

        const loaded = await repository.loadBySecretTokenOrFail("S-1");
        expect(loaded.email).toBe("alice@example.com");
        expect(loaded.secretToken).toBe("S-1");
      },
    );

    await RequestContext.run(
      new RequestContext({ type: "test" }),
      async (ctx) => {
        const em = orm.em.fork({ useContext: true });
        ctx.set(EntityManager, em);

        const preloaded = await repository.loadByEmailOrFail("bob@example.com");
        expect(preloaded.secretToken).toBeUndefined();

        const populated = await repository.loadBySecretTokenOrFail("S-2");
        expect(populated).toBe(preloaded);
        expect(populated.secretToken).toBe("S-2");
      },
    );
  });
});
