import "reflect-metadata";

import { type Opt, t, wrap } from "@mikro-orm/core";
import { Entity, PrimaryKey, Property } from "@mikro-orm/decorators/legacy";
import { MikroORM } from "@mikro-orm/pglite";
import { CryptService } from "@nest-boot/crypt";

import { EncryptedProperty, EncryptedType } from "../../src/index.js";

const TEST_SECRET = "myTestSecretThatIsAtLeast32Chars!";

@Entity()
class UserRecord {
  @PrimaryKey({ type: t.integer })
  id!: number;

  @EncryptedProperty({ context: "user:ssn" })
  ssn!: string;

  @EncryptedProperty({ context: "user:card" })
  creditCard!: string;

  @EncryptedProperty({ nullable: true, lazy: true, hidden: true })
  note?: string | null;
}

@Entity()
class BaseContextualEntity {
  @PrimaryKey({ type: t.integer })
  id!: number;

  @EncryptedProperty({ context: "base:secret" })
  secret!: string;
}

@Entity()
class DerivedEntity extends BaseContextualEntity {
  @EncryptedProperty()
  override secret: Opt<string> = "fallback";

  @EncryptedProperty()
  childSecret!: string;

  @EncryptedProperty({ nullable: true })
  nullableDefault: string | null = "nullable-fallback";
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

  it("transparently encrypts on write, decrypts on read by default, honors opt-in lazy/hidden options, and avoids phantom updates on flush", async () => {
    const em = orm.em.fork();
    const longNote = "\uFEFF" + "long-secret-".repeat(60);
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

    // Default query eagerly decrypts non-lazy encrypted columns while omitting opt-in lazy/hidden columns
    em.clear();
    const loadedDefault = await em.findOneOrFail(UserRecord, user.id);
    expect(loadedDefault.ssn).toBe("123-45-6789");
    expect(loadedDefault.creditCard).toBe("4111-1111-1111-1111");
    expect(loadedDefault.note).toBeUndefined();
    expect(wrap(loadedDefault).toObject()).toMatchObject({
      ssn: "123-45-6789",
      creditCard: "4111-1111-1111-1111",
    });
    expect(wrap(loadedDefault).toObject()).not.toHaveProperty("note");

    // Populating opt-in lazy column decrypts it on demand
    const loadedPopulated = await em.findOneOrFail(UserRecord, user.id, {
      populate: ["note"],
    });
    expect(loadedPopulated.note).toBe(longNote);

    const loadedTwin = await em.findOneOrFail(UserRecord, twin.id, {
      populate: ["note"],
    });
    expect(loadedTwin.note).toBe(
      "eyJhbGciOiJkaXIiLCJlbmMiOiJBMjU2R0NNIn0..AA.AA.AA",
    );

    // Unchanged flush produces no phantom UPDATE
    await em.flush();
    const [afterPopulatedFlushRow] = await em
      .getConnection()
      .execute<
        { ssn: string }[]
      >(`SELECT ssn FROM user_record WHERE id = ?`, [user.id]);
    expect(afterPopulatedFlushRow.ssn).toBe(createdRow.ssn);

    // Updating an encrypted field re-encrypts in DB and keeps plaintext in memory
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
    const reloaded = await em.findOneOrFail(UserRecord, user.id);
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

    const foundExists = await em.findOneOrFail(
      UserRecord,
      { note: { $exists: true } },
      { populate: ["note"] },
    );
    expect(foundExists.id).toBe(withNote.id);
    const foundMissing = await em.findOneOrFail(UserRecord, {
      note: { $exists: false },
    });
    expect(foundMissing.id).toBe(withNull.id);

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

  it("isolates parent and subclass metadata and supports overriding context to root", async () => {
    const em = orm.em.fork();
    const base = em.create(BaseContextualEntity, { secret: "base-val" });
    const derived = em.create(DerivedEntity, {
      secret: "derived-val",
      childSecret: "child-val",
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
      }[]
    >(`SELECT secret, child_secret FROM derived_entity WHERE id = ?`, [derived.id]);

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

    em.clear();
    const loadedBase = await em.findOneOrFail(BaseContextualEntity, base.id);
    const loadedDerived = await em.findOneOrFail(DerivedEntity, derived.id);
    expect(loadedBase.secret).toBe("base-val");
    expect(loadedDerived.secret).toBe("derived-val");
    expect(loadedDerived.childSecret).toBe("child-val");

    // Non-null JS initializers never emit plaintext SQL DEFAULT clauses, encrypt via onCreate,
    // and reject raw em.insert calls that omit the non-null encrypted column.
    const createSql = await orm.schema.getCreateSchemaSQL();
    expect(createSql.toLowerCase()).not.toContain("default 'fallback'");

    const defaulted = em.create(DerivedEntity, { childSecret: "from-create" });
    await em.persist(defaulted).flush();
    const [defaultedRow] = await em
      .getConnection()
      .execute<
        { secret: string }[]
      >(`SELECT secret FROM derived_entity WHERE id = ?`, [defaulted.id]);
    expect(defaulted.nullableDefault).toBe("nullable-fallback");
    expect(defaultedRow.secret.split(".")).toHaveLength(5);
    expect(await CryptService.decrypt(defaultedRow.secret)).toBe("fallback");

    const explicitNull = em.create(DerivedEntity, {
      childSecret: "explicit-null",
      nullableDefault: null,
    });
    await em.persist(explicitNull).flush();
    em.clear();
    const loadedExplicitNull = await em.findOneOrFail(
      DerivedEntity,
      explicitNull.id,
    );
    expect(loadedExplicitNull.nullableDefault).toBeNull();

    const upserted = await em.upsert(DerivedEntity, {
      id: defaulted.id + 100,
      childSecret: "from-upsert",
    });
    em.clear();
    const hydratedUpsert = await em.findOneOrFail(DerivedEntity, upserted.id);
    expect(hydratedUpsert.secret).toBe("fallback");

    await expect(
      em.insert(DerivedEntity, {
        childSecret: "omits-secret",
      }),
    ).rejects.toThrow();

    @Entity()
    class DirectEncryptedWithBadDefault {
      @PrimaryKey({ type: t.integer })
      id!: number;

      @Property({
        type: EncryptedType,
        columnType: "text",
        defaultRaw: "'plaintext'",
      })
      secret!: string;
    }

    await expect(
      MikroORM.init({
        entities: [DirectEncryptedWithBadDefault],
        dbName: "memory://",
      }),
    ).rejects.toThrow(
      "Encrypted properties do not support non-null SQL defaultRaw values.",
    );
  });
});
