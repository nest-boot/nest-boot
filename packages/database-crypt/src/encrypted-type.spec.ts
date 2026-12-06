import type { EntityProperty, Platform } from "@mikro-orm/core";
import { CryptService } from "@nest-boot/crypt";

import { EncryptedType } from "./encrypted-type.js";

const TEST_SECRET = "myTestSecretThatIsAtLeast32Chars!";
const ROTATED_SECRET = "anotherSecretKeyAtLeast32Chars!!";
const mockPlatform = {
  getTextTypeDeclarationSQL: () => "text",
} as unknown as Platform;

describe("EncryptedType", () => {
  beforeEach(() => {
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

    expect(() =>
      scopedType.convertToDatabaseValue("default-secret", mockPlatform, {
        mode: "discovery",
      }),
    ).toThrow(
      "Encrypted properties cannot infer or emit plaintext database defaults.",
    );
    expect(
      scopedType.convertToDatabaseValue(true, mockPlatform, {
        fromQuery: true,
        key: "$exists",
        mode: "query",
      }),
    ).toBe(true);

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

  it("compares JWE values statelessly by plaintext and rejects wrong contexts, malformed tokens, or rotated secrets", () => {
    const rootType = new EncryptedType();
    const scopedType = new EncryptedType("user:ssn");

    const jwe1 = scopedType.convertToDatabaseValue("same", mockPlatform);
    const jwe2 = scopedType.convertToDatabaseValue("same", mockPlatform);
    const otherJwe = scopedType.convertToDatabaseValue("other", mockPlatform);
    const wrongScope = rootType.convertToDatabaseValue("same", mockPlatform);

    expect(scopedType.compareValues(jwe1, jwe1)).toBe(true);
    expect(scopedType.compareValues(jwe1, jwe2)).toBe(true);
    expect(scopedType.compareValues(null, null)).toBe(true);
    expect(scopedType.compareValues(jwe1, null)).toBe(false);
    expect(scopedType.compareValues(undefined, jwe1)).toBe(false);
    expect(scopedType.compareValues(jwe1, otherJwe)).toBe(false);
    expect(scopedType.compareValues(jwe1, wrongScope)).toBe(false);
    expect(scopedType.compareValues("not-a-jwe", jwe1)).toBe(false);

    CryptService.init(ROTATED_SECRET);
    expect(() => scopedType.convertToJSValue(jwe1)).toThrow();
    expect(scopedType.compareValues(jwe1, jwe2)).toBe(false);
  });

  it("always resolves SQL column type to unbounded text and lifts non-null defaults into onCreate", () => {
    const type = new EncryptedType();

    expect(
      type.getColumnType(
        {
          columnTypes: ["varchar(64)"],
          length: 64,
        } as unknown as EntityProperty,
        mockPlatform,
      ),
    ).toBe("text");
    expect(type.getColumnType({} as EntityProperty, mockPlatform)).toBe("text");

    const propWithDefault = {
      name: "secret",
      default: "fallback",
    } as unknown as EntityProperty;
    type.prop = propWithDefault;
    expect(type.prop).toBe(propWithDefault);
    expect(type.getColumnType(propWithDefault, mockPlatform)).toBe("text");
    expect("default" in propWithDefault).toBe(false);
    expect(propWithDefault.onCreate?.({}, {} as never)).toBe("fallback");
    expect(
      propWithDefault.onCreate?.({ secret: null }, {} as never),
    ).toBeNull();
    type.prop = undefined;
    expect(type.prop).toBeUndefined();

    const existingHook = () => "custom";
    const propWithHook = {
      name: "secret",
      default: "fallback",
      onCreate: existingHook,
    } as unknown as EntityProperty;
    expect(type.getColumnType(propWithHook, mockPlatform)).toBe("text");
    expect(propWithHook.onCreate).toBe(existingHook);

    expect(() =>
      type.getColumnType(
        { default: 123 } as unknown as EntityProperty,
        mockPlatform,
      ),
    ).toThrow(new TypeError("Encrypted property value must be a string."));
    expect(() => {
      type.prop = { defaultRaw: "'plaintext'" } as unknown as EntityProperty;
    }).toThrow(
      "Encrypted properties do not support non-null SQL defaultRaw values.",
    );
    expect(() => {
      type.prop = { concurrencyCheck: true } as unknown as EntityProperty;
    }).toThrow(
      "Encrypted properties cannot be used as optimistic concurrency checks.",
    );
    expect(
      type.getColumnType(
        { defaultRaw: "null", default: null } as unknown as EntityProperty,
        mockPlatform,
      ),
    ).toBe("text");
  });
});
