import "reflect-metadata";

import {
  type EntityMetadata,
  MetadataStorage,
  type Opt,
  t,
} from "@mikro-orm/core";
import { Entity, PrimaryKey } from "@mikro-orm/decorators/legacy";

import { EncryptedProperty, EncryptedType } from "../index.js";

@Entity()
class ParentEntity {
  @PrimaryKey({ type: t.integer })
  id!: number;

  @EncryptedProperty({ type: t.string, context: "parent:secret" })
  secret!: string;
}

@Entity()
class ChildEntity extends ParentEntity {
  @EncryptedProperty({ type: t.string })
  override secret: Opt<string> = "";

  @EncryptedProperty({ type: t.string, context: "stacked:outer" })
  @EncryptedProperty({ type: t.string, hidden: false, lazy: false })
  outerScoped!: string;

  @EncryptedProperty({ type: t.string })
  @EncryptedProperty({ type: t.string, context: "stacked:inner" })
  innerScoped!: string;
}

describe("EncryptedProperty (unit)", () => {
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

  it("registers EncryptedType with hidden/lazy defaults, subclass isolation, and stacked context merging", () => {
    const allMeta = Object.values(MetadataStorage.getMetadata());
    const parentMeta = allMeta.find(
      (meta): meta is EntityMetadata => meta.class === ParentEntity,
    );
    const childMeta = allMeta.find(
      (meta): meta is EntityMetadata => meta.class === ChildEntity,
    );
    if (!parentMeta || !childMeta) {
      throw new Error("Expected decorator metadata to be registered");
    }

    const parentSecret = parentMeta.properties.secret;
    expect(parentSecret.hidden).toBe(true);
    expect(parentSecret.lazy).toBe(true);
    expect(parentSecret.type).toBeInstanceOf(EncryptedType);
    expect((parentSecret.type as unknown as EncryptedType).context).toBe(
      "parent:secret",
    );

    expect(
      (childMeta.properties.secret.type as unknown as EncryptedType).context,
    ).toBeUndefined();
    expect(childMeta.properties.outerScoped.hidden).toBe(false);
    expect(childMeta.properties.outerScoped.lazy).toBe(false);
    expect(
      (childMeta.properties.outerScoped.type as unknown as EncryptedType)
        .context,
    ).toBe("stacked:outer");
    expect(
      (childMeta.properties.innerScoped.type as unknown as EncryptedType)
        .context,
    ).toBe("stacked:inner");
  });
});
