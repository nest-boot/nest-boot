import "reflect-metadata";

import { type Opt, t, wrap } from "@mikro-orm/core";
import { Entity, PrimaryKey } from "@mikro-orm/decorators/legacy";
import { MikroORM } from "@mikro-orm/pglite";
import { CryptService } from "@nest-boot/crypt";

import { EncryptedProperty } from "../../src/index.js";

const TEST_SECRET = "myTestSecretThatIsAtLeast32Chars!";

@Entity()
class UserRecord {
  @PrimaryKey({ type: t.integer })
  id!: number;

  @EncryptedProperty({ type: t.string, context: "user:ssn" })
  ssn!: string;

  @EncryptedProperty({ type: t.string, context: "user:card" })
  creditCard!: string;

  @EncryptedProperty({ type: t.string, nullable: true })
  note?: string | null;
}

@Entity()
class BaseContextualEntity {
  @PrimaryKey({ type: t.integer })
  id!: number;

  @EncryptedProperty({ type: t.string, context: "base:secret" })
  secret!: string;
}

@Entity()
class DerivedEntity extends BaseContextualEntity {
  @EncryptedProperty({ type: t.string })
  override secret: Opt<string> = "";

  @EncryptedProperty({ type: t.string })
  childSecret!: string;

  @EncryptedProperty({ type: t.string, context: "dup:outer" })
  @EncryptedProperty()
  outerToken!: string;

  @EncryptedProperty({ type: t.string })
  @EncryptedProperty({ type: t.string, context: "dup:inner" })
  innerToken!: string;
}

describe("EncryptedProperty PGlite persistence", () => {
  let orm: MikroORM;

  beforeAll(async () => {
    CryptService.init(TEST_SECRET);
    orm = await MikroORM.init({
      entities: [UserRecord, BaseContextualEntity, DerivedEntity],
      dbName: "memory://",
    });
    await orm.schema.create();
  });

  afterAll(async () => {
    await orm.close(true);
  });

  beforeEach(async () => {
    await orm.schema.clear();
  });

  it("encrypts contextual and unscoped fields on create and update, hides them by default, and avoids re-encrypting unchanged rows", async () => {
    const em = orm.em.fork();
    const user = em.create(UserRecord, {
      ssn: "123-45-6789",
      creditCard: "4111-1111-1111-1111",
      note: "root-note",
    });
    await em.persist(user).flush();

    const [createdRow] = await em.getConnection().execute<
      {
        ssn: string;
        credit_card: string;
        note: string;
      }[]
    >(`SELECT ssn, credit_card, note FROM user_record WHERE id = ?`, [user.id]);

    expect(createdRow.ssn.split(".")).toHaveLength(5);
    expect(
      await CryptService.decrypt(createdRow.ssn, { context: "user:ssn" }),
    ).toBe("123-45-6789");
    expect(
      await CryptService.decrypt(createdRow.credit_card, {
        context: "user:card",
      }),
    ).toBe("4111-1111-1111-1111");
    expect(await CryptService.decrypt(createdRow.note)).toBe("root-note");

    await expect(CryptService.decrypt(createdRow.ssn)).rejects.toThrow();
    await expect(
      CryptService.decrypt(createdRow.ssn, { context: "user:card" }),
    ).rejects.toThrow();
    await expect(
      CryptService.decrypt(createdRow.note, { context: "user:ssn" }),
    ).rejects.toThrow();

    // Unchanged flush does not re-encrypt
    await em.flush();
    const [unchangedRow] = await em
      .getConnection()
      .execute<
        { ssn: string }[]
      >(`SELECT ssn FROM user_record WHERE id = ?`, [user.id]);
    expect(unchangedRow.ssn).toBe(createdRow.ssn);

    // Update re-encrypts with the configured context
    wrap(user).assign({ ssn: "999-99-9999" });
    await em.flush();

    em.clear();
    const loadedDefault = await em.findOneOrFail(UserRecord, user.id);
    expect(wrap(loadedDefault).toObject()).not.toHaveProperty("ssn");

    const loadedPopulated = await em.findOneOrFail(UserRecord, user.id, {
      populate: ["ssn"],
    });
    expect(loadedPopulated.ssn.split(".")).toHaveLength(5);
    expect(
      await CryptService.decrypt(loadedPopulated.ssn, { context: "user:ssn" }),
    ).toBe("999-99-9999");
  });

  it("supports null and non-null queries on nullable encrypted fields", async () => {
    const em = orm.em.fork();
    const withNull = em.create(UserRecord, {
      ssn: "111-11-1111",
      creditCard: "4111-0000",
      note: null,
    });
    const withNote = em.create(UserRecord, {
      ssn: "222-22-2222",
      creditCard: "4111-9999",
      note: "encrypted-note",
    });
    await em.persist([withNull, withNote]).flush();
    em.clear();

    const foundNull = await em.findOneOrFail(
      UserRecord,
      { note: null },
      { populate: ["note"] },
    );
    expect(foundNull.id).toBe(withNull.id);
    expect(foundNull.note).toBeNull();

    const foundNotNull = await em.findOneOrFail(
      UserRecord,
      { note: { $ne: null } },
      { populate: ["note"] },
    );
    expect(foundNotNull.id).toBe(withNote.id);
    expect(await CryptService.decrypt(foundNotNull.note ?? "")).toBe(
      "encrypted-note",
    );
  });

  it("isolates parent and subclass metadata, supports overriding context to root, and deduplicates stacked decorators", async () => {
    const em = orm.em.fork();
    const base = em.create(BaseContextualEntity, { secret: "base-val" });
    const derived = em.create(DerivedEntity, {
      secret: "derived-val",
      childSecret: "child-val",
      outerToken: "outer-val",
      innerToken: "inner-val",
    });
    await em.persist([base, derived]).flush();

    const [baseRow] = await em
      .getConnection()
      .execute<
        { secret: string }[]
      >(`SELECT secret FROM base_contextual_entity WHERE id = ?`, [base.id]);
    const [derivedRow] = await em.getConnection().execute<
      {
        secret: string;
        child_secret: string;
        outer_token: string;
        inner_token: string;
      }[]
    >(`SELECT secret, child_secret, outer_token, inner_token FROM derived_entity WHERE id = ?`, [derived.id]);

    expect(
      await CryptService.decrypt(baseRow.secret, { context: "base:secret" }),
    ).toBe("base-val");
    await expect(CryptService.decrypt(baseRow.secret)).rejects.toThrow();

    expect(await CryptService.decrypt(derivedRow.secret)).toBe("derived-val");
    await expect(
      CryptService.decrypt(derivedRow.secret, { context: "base:secret" }),
    ).rejects.toThrow();
    expect(await CryptService.decrypt(derivedRow.child_secret)).toBe(
      "child-val",
    );
    expect(
      await CryptService.decrypt(derivedRow.outer_token, {
        context: "dup:outer",
      }),
    ).toBe("outer-val");
    expect(
      await CryptService.decrypt(derivedRow.inner_token, {
        context: "dup:inner",
      }),
    ).toBe("inner-val");
  });
});
