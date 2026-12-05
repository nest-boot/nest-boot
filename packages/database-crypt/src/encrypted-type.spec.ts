import type { EntityProperty, Platform } from "@mikro-orm/core";
import { CryptService } from "@nest-boot/crypt";

import { EncryptedType } from "./encrypted-type.js";

const TEST_SECRET = "myTestSecretThatIsAtLeast32Chars!";
const mockPlatform = {
  getTextTypeDeclarationSQL: () => "text",
  getVarcharTypeDeclarationSQL: (prop: EntityProperty) =>
    `varchar(${prop.length ?? 255})`,
} as unknown as Platform;

describe("EncryptedType", () => {
  beforeAll(() => {
    CryptService.init(TEST_SECRET);
  });

  it("validates context in constructor and exposes metadata flags", () => {
    for (const invalid of ["", "   ", null as unknown as string]) {
      expect(() => new EncryptedType(invalid)).toThrow(
        "EncryptedProperty context must be a non-empty string.",
      );
    }

    const rootType = new EncryptedType();
    const scopedType = new EncryptedType("user:ssn");
    expect(rootType.context).toBeUndefined();
    expect(scopedType.context).toBe("user:ssn");
    expect(rootType.compareAsType()).toBe("string");
    expect(rootType.ensureComparable()).toBe(false);
  });

  it("handles nullish, discovery, query, invalid types, and sync round-trip conversion", () => {
    const scopedType = new EncryptedType("user:ssn");

    expect(scopedType.convertToDatabaseValue(null, mockPlatform)).toBeNull();
    expect(
      scopedType.convertToDatabaseValue(undefined, mockPlatform),
    ).toBeUndefined();
    expect(scopedType.convertToJSValue(null)).toBeNull();
    expect(scopedType.convertToJSValue(undefined)).toBeUndefined();

    expect(
      scopedType.convertToDatabaseValue("default-secret", mockPlatform, {
        mode: "discovery",
      }),
    ).toBe("default-secret");

    expect(() =>
      scopedType.convertToDatabaseValue("123-45-6789", mockPlatform, {
        mode: "query",
      }),
    ).toThrow(
      "Encrypted properties cannot be queried by value; filter by null or non-encrypted columns instead.",
    );

    expect(() =>
      scopedType.convertToDatabaseValue(123 as unknown as string, mockPlatform),
    ).toThrow(new TypeError("Encrypted property value must be a string."));
    expect(() => scopedType.convertToJSValue(123 as unknown as string)).toThrow(
      new TypeError("Encrypted database value must be a string."),
    );

    const jwe1 = scopedType.convertToDatabaseValue("123-45-6789", mockPlatform);
    const jwe2 = scopedType.convertToDatabaseValue("123-45-6789", mockPlatform);
    expect(jwe1).not.toBe(jwe2);
    expect(scopedType.convertToJSValue(jwe1)).toBe("123-45-6789");
    expect(scopedType.convertToJSValue(jwe2)).toBe("123-45-6789");
  });

  it("compares JWE values by decrypted plaintext and handles nullish or unreadable ciphertexts", () => {
    const rootType = new EncryptedType();
    const scopedType = new EncryptedType("user:ssn");

    const a1 = scopedType.convertToDatabaseValue("same", mockPlatform);
    const a2 = scopedType.convertToDatabaseValue("same", mockPlatform);
    const b = scopedType.convertToDatabaseValue("different", mockPlatform);
    const wrongScope = rootType.convertToDatabaseValue("same", mockPlatform);

    expect(scopedType.compareValues(a1, a1)).toBe(true);
    expect(scopedType.compareValues(null, null)).toBe(true);
    expect(scopedType.compareValues(a1, null)).toBe(false);
    expect(scopedType.compareValues(undefined, a1)).toBe(false);
    expect(scopedType.compareValues(a1, a2)).toBe(true);
    expect(scopedType.compareValues(a1, b)).toBe(false);
    expect(scopedType.compareValues(a1, wrongScope)).toBe(false);
    expect(scopedType.compareValues("not-a-jwe", a1)).toBe(false);
  });

  it("resolves column types from explicit columnTypes, explicit length, or unbounded text default", () => {
    const type = new EncryptedType();

    expect(
      type.getColumnType(
        { columnTypes: ["citext"] } as unknown as EntityProperty,
        mockPlatform,
      ),
    ).toBe("citext");
    expect(
      type.getColumnType(
        { length: 512 } as unknown as EntityProperty,
        mockPlatform,
      ),
    ).toBe("varchar(512)");
    expect(type.getColumnType({} as EntityProperty, mockPlatform)).toBe("text");
  });
});
