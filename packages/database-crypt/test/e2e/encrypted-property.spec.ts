import "reflect-metadata";

import { type Opt, t, wrap } from "@mikro-orm/core";
import { Entity, PrimaryKey } from "@mikro-orm/decorators/legacy";
import { MikroORM } from "@mikro-orm/pglite";
import { CryptService } from "@nest-boot/crypt";
import { vi } from "vitest";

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
    // Initialize MikroORM BEFORE CryptService.init to prove metadata discovery
    // on default property initializers does not depend on runtime secrets.
    (CryptService as unknown as { _instance: undefined })._instance = undefined;
    orm = await MikroORM.init({
      entities: [UserRecord, BaseContextualEntity, DerivedEntity],
      dbName: "memory://",
    });
    await orm.schema.create();
    CryptService.init(TEST_SECRET);
  });

  afterAll(async () => {
    await orm.close(true);
  });

  beforeEach(async () => {
    await orm.schema.clear();
  });

  it("transparently encrypts on write, keeps plaintext in memory, avoids phantom updates on flush, and automatically decrypts on populate", async () => {
    const em = orm.em.fork();
    const longNote = "long-secret-".repeat(60);
    const user = em.create(UserRecord, {
      ssn: "123-45-6789",
      creditCard: "4111-1111-1111-1111",
      note: longNote,
    });
    const twin = em.create(UserRecord, {
      ssn: "123-45-6789",
      creditCard: "4111-1111-1111-1111",
      note: "eyJhbGciOiJkaXIiLCJlbmMiOiJBMjU2R0NNIn0..AA.AA.AA",
    });
    await em.persist([user, twin]).flush();

    // In-memory properties remain plaintext after flush
    expect(user.ssn).toBe("123-45-6789");
    expect(user.creditCard).toBe("4111-1111-1111-1111");
    expect(user.note).toBe(longNote);
    expect(twin.note).toBe("eyJhbGciOiJkaXIiLCJlbmMiOiJBMjU2R0NNIn0..AA.AA.AA");

    const rows = await em.getConnection().execute<
      {
        id: number;
        ssn: string;
        credit_card: string;
        note: string;
      }[]
    >(`SELECT id, ssn, credit_card, note FROM user_record ORDER BY id ASC`);
    const [createdRow, twinRow] = rows;

    // Database stores randomized 5-part Compact JWE strings isolated by HKDF context
    expect(createdRow.ssn.split(".")).toHaveLength(5);
    expect(createdRow.ssn).not.toBe(twinRow.ssn);
    expect(
      await CryptService.decrypt(createdRow.ssn, { context: "user:ssn" }),
    ).toBe("123-45-6789");
    expect(
      await CryptService.decrypt(createdRow.credit_card, {
        context: "user:card",
      }),
    ).toBe("4111-1111-1111-1111");
    expect(await CryptService.decrypt(createdRow.note)).toBe(longNote);
    expect(await CryptService.decrypt(twinRow.note)).toBe(
      "eyJhbGciOiJkaXIiLCJlbmMiOiJBMjU2R0NNIn0..AA.AA.AA",
    );

    await expect(CryptService.decrypt(createdRow.ssn)).rejects.toThrow();
    await expect(
      CryptService.decrypt(createdRow.ssn, { context: "user:card" }),
    ).rejects.toThrow();
    await expect(
      CryptService.decrypt(createdRow.note, { context: "user:ssn" }),
    ).rejects.toThrow();

    // Unchanged flush on in-memory entity does not rewrite ciphertext in DB
    await em.flush();
    const [unchangedRow] = await em
      .getConnection()
      .execute<
        { ssn: string }[]
      >(`SELECT ssn FROM user_record WHERE id = ?`, [user.id]);
    expect(unchangedRow.ssn).toBe(createdRow.ssn);

    // Default query hides lazy encrypted columns and performs zero crypto on flush
    em.clear();
    const encryptSpy = vi.spyOn(CryptService.instance, "encryptSync");
    const decryptSpy = vi.spyOn(CryptService.instance, "decryptSync");
    const loadedDefault = await em.findOneOrFail(UserRecord, user.id);
    expect(wrap(loadedDefault).toObject()).not.toHaveProperty("ssn");
    await em.flush();
    expect(encryptSpy).not.toHaveBeenCalled();
    expect(decryptSpy).not.toHaveBeenCalled();

    const loadedPopulated = await em.findOneOrFail(UserRecord, user.id, {
      populate: ["ssn", "creditCard", "note"],
    });
    expect(loadedPopulated.ssn).toBe("123-45-6789");
    expect(loadedPopulated.creditCard).toBe("4111-1111-1111-1111");
    expect(loadedPopulated.note).toBe(longNote);

    const loadedTwin = await em.findOneOrFail(UserRecord, twin.id, {
      populate: ["note"],
    });
    expect(loadedTwin.note).toBe(
      "eyJhbGciOiJkaXIiLCJlbmMiOiJBMjU2R0NNIn0..AA.AA.AA",
    );

    // Unchanged flush after populate performs zero decryptions (LRU cache hit) and no phantom UPDATE
    decryptSpy.mockClear();
    await em.flush();
    expect(decryptSpy).not.toHaveBeenCalled();
    encryptSpy.mockRestore();
    decryptSpy.mockRestore();
    const [afterPopulatedFlushRow] = await em
      .getConnection()
      .execute<
        { ssn: string }[]
      >(`SELECT ssn FROM user_record WHERE id = ?`, [user.id]);
    expect(afterPopulatedFlushRow.ssn).toBe(createdRow.ssn);

    // Updating a populated field re-encrypts in DB and keeps plaintext in memory
    wrap(loadedPopulated).assign({ ssn: "999-99-9999" });
    await em.flush();
    expect(loadedPopulated.ssn).toBe("999-99-9999");

    const [updatedRow] = await em
      .getConnection()
      .execute<
        { ssn: string }[]
      >(`SELECT ssn FROM user_record WHERE id = ?`, [user.id]);
    expect(updatedRow.ssn).not.toBe(createdRow.ssn);
    expect(
      await CryptService.decrypt(updatedRow.ssn, { context: "user:ssn" }),
    ).toBe("999-99-9999");

    em.clear();
    const reloaded = await em.findOneOrFail(UserRecord, user.id, {
      populate: ["ssn"],
    });
    expect(reloaded.ssn).toBe("999-99-9999");
  });

  it("supports null / non-null filters and nativeUpdate while rejecting equality filters on encrypted fields", async () => {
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
    expect(foundNotNull.note).toBe("encrypted-note");

    await expect(
      em.findOne(UserRecord, { ssn: "222-22-2222" }),
    ).rejects.toThrow(
      "Encrypted properties cannot be queried by value; filter by null or non-encrypted columns instead.",
    );

    await em.nativeUpdate(
      UserRecord,
      { id: withNote.id },
      { note: "updated-via-native" },
    );
    em.clear();
    const afterNative = await em.findOneOrFail(UserRecord, withNote.id, {
      populate: ["note"],
    });
    expect(afterNative.note).toBe("updated-via-native");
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

    em.clear();
    const loadedBase = await em.findOneOrFail(BaseContextualEntity, base.id, {
      populate: ["secret"],
    });
    const loadedDerived = await em.findOneOrFail(DerivedEntity, derived.id, {
      populate: ["secret", "childSecret", "outerToken", "innerToken"],
    });
    expect(loadedBase.secret).toBe("base-val");
    expect(loadedDerived.secret).toBe("derived-val");
    expect(loadedDerived.childSecret).toBe("child-val");
    expect(loadedDerived.outerToken).toBe("outer-val");
    expect(loadedDerived.innerToken).toBe("inner-val");
  });
});
