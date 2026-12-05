import "reflect-metadata";

import { type EventArgs, t } from "@mikro-orm/core";

import { HashedProperty } from "../index.js";

class ParentEntity {
  @HashedProperty({ type: t.string })
  parentPassword!: string;
}

class ChildEntity extends ParentEntity {
  @HashedProperty({ type: t.string })
  @HashedProperty()
  childPassword!: string;
}

describe("HashedProperty (unit)", () => {
  it("rejects symbol property keys", () => {
    expect(() => {
      HashedProperty()({}, Symbol("password"));
    }).toThrow(
      "HashedProperty decorator can only be used on string properties.",
    );
  });

  it("attaches distinct __hashProperties__ hooks across parent and child prototypes", () => {
    expect(
      Object.prototype.hasOwnProperty.call(
        ParentEntity.prototype,
        "__hashProperties__",
      ),
    ).toBe(true);
    expect(
      Object.prototype.hasOwnProperty.call(
        ChildEntity.prototype,
        "__hashProperties__",
      ),
    ).toBe(true);
    expect(
      typeof Reflect.get(ParentEntity.prototype, "__hashProperties__"),
    ).toBe("function");
  });

  it("skips existing Argon2 hashes, non-strings, missing changeSet/payload, and prototypes without metadata", async () => {
    const hook = Reflect.get(ParentEntity.prototype, "__hashProperties__") as (
      this: object,
      args: EventArgs<ParentEntity>,
    ) => Promise<void>;

    const prehashed = "$argon2id$v=19$m=65536,t=3,p=4$salt$digest";
    const hashedTarget = Object.assign(new ParentEntity(), {
      parentPassword: prehashed,
    });
    await hook.call(hashedTarget, {
      changeSet: { payload: { parentPassword: prehashed } },
    } as unknown as EventArgs<ParentEntity>);
    expect(hashedTarget.parentPassword).toBe(prehashed);

    const numericTarget = Object.assign(new ParentEntity(), {
      parentPassword: 12345 as unknown as string,
    });
    await hook.call(numericTarget, {
      changeSet: { payload: { parentPassword: 12345 } },
    } as unknown as EventArgs<ParentEntity>);
    expect(numericTarget.parentPassword).toBe(12345);

    const unchangedTarget = Object.assign(new ParentEntity(), {
      parentPassword: "plain",
    });
    await hook.call(unchangedTarget, {} as EventArgs<ParentEntity>);
    expect(unchangedTarget.parentPassword).toBe("plain");
    await hook.call(unchangedTarget, {
      changeSet: {},
    } as unknown as EventArgs<ParentEntity>);
    expect(unchangedTarget.parentPassword).toBe("plain");

    const bareInstance = Object.create({}) as Record<string, unknown>;
    await hook.call(bareInstance, {
      changeSet: { payload: { parentPassword: "plain" } },
    } as unknown as EventArgs<ParentEntity>);
    expect(bareInstance.parentPassword).toBeUndefined();
  });
});
