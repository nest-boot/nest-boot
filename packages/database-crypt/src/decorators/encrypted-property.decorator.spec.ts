import "reflect-metadata";

import { type EventArgs, t } from "@mikro-orm/core";
import { CryptService } from "@nest-boot/crypt";

import { EncryptedProperty } from "../index.js";

const TEST_SECRET = "myTestSecretThatIsAtLeast32Chars!";

class ParentEntity {
  @EncryptedProperty({ type: t.string })
  parentSecret!: string;
}

class ChildEntity extends ParentEntity {
  @EncryptedProperty({ type: t.string })
  childSecret!: string;
}

describe("EncryptedProperty (unit)", () => {
  beforeAll(() => {
    CryptService.init(TEST_SECRET);
  });

  it("rejects symbol property keys and empty or non-string contexts", () => {
    expect(() => {
      EncryptedProperty()({}, Symbol("ssn"));
    }).toThrow(
      "EncryptedProperty decorator can only be used on string properties.",
    );
    for (const context of ["", "   ", null as unknown as string]) {
      expect(() => EncryptedProperty({ context })).toThrow(
        "EncryptedProperty context must be a non-empty string.",
      );
    }
  });

  it("attaches distinct __encryptProperties__ hooks across parent and child prototypes", () => {
    expect(
      Object.prototype.hasOwnProperty.call(
        ParentEntity.prototype,
        "__encryptProperties__",
      ),
    ).toBe(true);
    expect(
      Object.prototype.hasOwnProperty.call(
        ChildEntity.prototype,
        "__encryptProperties__",
      ),
    ).toBe(true);
    expect(
      typeof Reflect.get(ParentEntity.prototype, "__encryptProperties__"),
    ).toBe("function");
  });

  it("skips non-strings, already-encrypted JWE values, missing changeSet, and prototypes without metadata", async () => {
    const hook = Reflect.get(
      ParentEntity.prototype,
      "__encryptProperties__",
    ) as (this: object, args: EventArgs<ParentEntity>) => Promise<void>;

    const numericTarget = Object.assign(new ParentEntity(), {
      parentSecret: 12345 as unknown as string,
    });
    await hook.call(numericTarget, {
      changeSet: { payload: { parentSecret: 12345 } },
    } as unknown as EventArgs<ParentEntity>);
    expect(numericTarget.parentSecret).toBe(12345);

    const encrypted = await CryptService.encrypt("secret");
    const jweTarget = Object.assign(new ParentEntity(), {
      parentSecret: encrypted,
    });
    await hook.call(jweTarget, {
      changeSet: { payload: { parentSecret: encrypted } },
    } as unknown as EventArgs<ParentEntity>);
    expect(jweTarget.parentSecret).toBe(encrypted);

    const noChangeSetTarget = Object.assign(new ParentEntity(), {
      parentSecret: "plain",
    });
    await hook.call(noChangeSetTarget, {} as EventArgs<ParentEntity>);
    expect(noChangeSetTarget.parentSecret).toBe("plain");

    const bareInstance = Object.create({}) as Record<string, unknown>;
    await hook.call(bareInstance, {
      changeSet: { payload: { parentSecret: "plain" } },
    } as unknown as EventArgs<ParentEntity>);
    expect(bareInstance.parentSecret).toBeUndefined();
  });
});
