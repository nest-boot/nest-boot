import "reflect-metadata";

import { t, wrap } from "@mikro-orm/core";
import { Entity, PrimaryKey } from "@mikro-orm/decorators/legacy";
import { MikroORM } from "@mikro-orm/pglite";
import { HashService } from "@nest-boot/hash";

import { HashedProperty } from "../../src/index.js";

@Entity()
class UserRecord {
  @PrimaryKey({ type: t.integer })
  id!: number;

  @HashedProperty({ type: t.string })
  password!: string;

  @HashedProperty({ type: t.string, nullable: true })
  apiKey?: string | null;
}

@Entity()
class ParentAccount {
  @PrimaryKey({ type: t.integer })
  id!: number;

  @HashedProperty({ type: t.string })
  parentPassword!: string;
}

@Entity()
class ChildAccount extends ParentAccount {
  @HashedProperty({ type: t.string })
  @HashedProperty()
  childPassword!: string;
}

describe("HashedProperty PGlite persistence", () => {
  let orm: MikroORM;

  beforeAll(async () => {
    HashService.init();
    orm = await MikroORM.init({
      entities: [UserRecord, ParentAccount, ChildAccount],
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

  it("hashes multiple properties on create, hides them by default, rehashes on update, and skips unchanged flushes", async () => {
    const em = orm.em.fork();
    const user = em.create(UserRecord, {
      password: "pass123",
      apiKey: "key456",
    });
    await em.persist(user).flush();

    const initialHash = user.password;
    expect(initialHash).toContain("$argon2");
    expect(user.apiKey).toContain("$argon2");
    expect(await HashService.verify(initialHash, "pass123")).toBe(true);
    expect(await HashService.verify(user.apiKey ?? "", "key456")).toBe(true);

    em.clear();
    const loadedDefault = await em.findOneOrFail(UserRecord, user.id);
    expect(wrap(loadedDefault).toObject()).not.toHaveProperty("password");

    const loadedPopulated = await em.findOneOrFail(UserRecord, user.id, {
      populate: ["password"],
    });
    await em.flush();
    expect(loadedPopulated.password).toBe(initialHash);

    wrap(loadedPopulated).assign({ password: "updated" });
    await em.flush();
    expect(loadedPopulated.password).toContain("$argon2");
    expect(loadedPopulated.password).not.toBe(initialHash);
    expect(await HashService.verify(loadedPopulated.password, "updated")).toBe(
      true,
    );
  });

  it("hashes inherited and stacked-decorator properties once without cross-hierarchy leakage", async () => {
    const em = orm.em.fork();
    const parent = em.create(ParentAccount, { parentPassword: "only-parent" });
    const child = em.create(ChildAccount, {
      parentPassword: "parent123",
      childPassword: "child456",
    });
    await em.persist([parent, child]).flush();

    expect(await HashService.verify(parent.parentPassword, "only-parent")).toBe(
      true,
    );
    expect(await HashService.verify(child.parentPassword, "parent123")).toBe(
      true,
    );
    expect(await HashService.verify(child.childPassword, "child456")).toBe(
      true,
    );
  });
});
