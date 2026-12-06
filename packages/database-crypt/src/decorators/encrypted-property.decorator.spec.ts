import "reflect-metadata";

import {
  type EntityMetadata,
  MetadataStorage,
  type Opt,
  t,
} from "@mikro-orm/core";
import { Entity, PrimaryKey } from "@mikro-orm/decorators/legacy";

import {
  EncryptedProperty,
  type EncryptedPropertyOptions,
  EncryptedType,
} from "../index.js";

@Entity()
class ParentEntity {
  @PrimaryKey({ type: t.integer })
  id!: number;

  @EncryptedProperty({ context: "parent:secret" })
  secret!: string;
}

@Entity()
class ChildEntity extends ParentEntity {
  @EncryptedProperty()
  override secret: Opt<string> = "";

  @EncryptedProperty({ context: "child:lazy", hidden: true, lazy: true })
  lazySecret!: string;
}

describe("EncryptedProperty (unit)", () => {
  it("rejects symbol property keys, empty contexts, and forbidden storage type options", () => {
    expect(() => {
      EncryptedProperty()({}, Symbol("ssn"));
    }).toThrow(
      "EncryptedProperty decorator can only be used on string properties.",
    );

    for (const context of ["", "   ", 123 as unknown as string]) {
      expect(() => EncryptedProperty({ context })).toThrow(
        "EncryptedProperty context must be a non-empty string.",
      );
    }

    for (const invalidOption of [
      { type: t.string },
      { columnType: "varchar(255)" },
      { columnTypes: ["text"] },
      { length: 255 },
    ]) {
      expect(() =>
        EncryptedProperty(invalidOption as unknown as EncryptedPropertyOptions),
      ).toThrow(
        "EncryptedProperty fixes its storage type to text and does not accept type, columnType, columnTypes, or length.",
      );
    }
    expect(() =>
      EncryptedProperty({
        defaultRaw: "'plain'",
      } as unknown as EncryptedPropertyOptions),
    ).toThrow("EncryptedProperty does not accept defaultRaw.");
    expect(() =>
      EncryptedProperty({
        concurrencyCheck: true,
      } as unknown as EncryptedPropertyOptions),
    ).toThrow("EncryptedProperty does not accept concurrencyCheck.");
  });

  it("registers EncryptedType with Property defaults, option overrides, and subclass isolation", () => {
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
    expect(parentSecret.hidden).toBeUndefined();
    expect(parentSecret.lazy).toBeUndefined();
    expect(parentSecret.type).toBeInstanceOf(EncryptedType);
    expect((parentSecret.type as unknown as EncryptedType).context).toBe(
      "parent:secret",
    );

    expect(
      (childMeta.properties.secret.type as unknown as EncryptedType).context,
    ).toBeUndefined();
    expect(childMeta.properties.lazySecret.hidden).toBe(true);
    expect(childMeta.properties.lazySecret.lazy).toBe(true);
    expect(
      (childMeta.properties.lazySecret.type as unknown as EncryptedType)
        .context,
    ).toBe("child:lazy");
  });
});
