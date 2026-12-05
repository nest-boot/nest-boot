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

  @EncryptedProperty({ context: "stacked:outer" })
  @EncryptedProperty({ hidden: false, lazy: false })
  outerScoped!: string;

  @EncryptedProperty()
  @EncryptedProperty({ context: "stacked:inner" })
  innerScoped!: string;
}

// Compile-time assertions verifying storage type options are forbidden on EncryptedPropertyOptions
export const validOptions: EncryptedPropertyOptions<ParentEntity> = {
  context: "parent:secret",
  nullable: true,
  lazy: false,
};

export const forbiddenType: EncryptedPropertyOptions<ParentEntity> = {
  // @ts-expect-error EncryptedProperty fixes its storage type to text.
  type: t.string,
};

export const forbiddenColumnType: EncryptedPropertyOptions<ParentEntity> = {
  // @ts-expect-error EncryptedProperty fixes its storage type to text.
  columnType: "varchar(255)",
};

export const forbiddenColumnTypes: EncryptedPropertyOptions<ParentEntity> = {
  // @ts-expect-error EncryptedProperty fixes its storage type to text.
  columnTypes: ["varchar(255)"],
};

export const forbiddenLength: EncryptedPropertyOptions<ParentEntity> = {
  // @ts-expect-error EncryptedProperty fixes its storage type to text.
  length: 255,
};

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
