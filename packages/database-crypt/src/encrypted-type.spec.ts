import type { EntityProperty, Platform } from "@mikro-orm/core";
import { CryptService } from "@nest-boot/crypt";
import { vi } from "vitest";

import { EncryptedType } from "./encrypted-type.js";

const TEST_SECRET = "myTestSecretThatIsAtLeast32Chars!";
const ROTATED_SECRET = "anotherSecretKeyAtLeast32Chars!!";
const mockPlatform = {
  getTextTypeDeclarationSQL: () => "text",
  getVarcharTypeDeclarationSQL: (prop: EntityProperty) =>
    `varchar(${prop.length ?? 255})`,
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

  it("compares JWE values without redundant decryptions via bounded LRU cache and isolates rotated secrets", () => {
    const rootType = new EncryptedType();
    const scopedType = new EncryptedType("user:ssn", 2);

    // External JWEs simulating cold database row hydrations
    const externalJwe1 = CryptService.encryptSync("same", {
      context: "user:ssn",
    });
    const externalJwe2 = CryptService.encryptSync("other", {
      context: "user:ssn",
    });
    const externalJwe3 = CryptService.encryptSync("third", {
      context: "user:ssn",
    });
    const decryptSpy = vi.spyOn(CryptService.instance, "decryptSync");

    // Cold hydration decrypts once, second read hits hydrated LRU cache (promoting externalJwe1)
    expect(scopedType.convertToJSValue(externalJwe1)).toBe("same");
    expect(decryptSpy).toHaveBeenCalledTimes(1);
    expect(scopedType.convertToJSValue(externalJwe2)).toBe("other");
    expect(decryptSpy).toHaveBeenCalledTimes(2);
    expect(scopedType.convertToJSValue(externalJwe1)).toBe("same");
    expect(decryptSpy).toHaveBeenCalledTimes(2);

    // Repeated prepared snapshot candidates hit the separate prepared cache without evicting hydrated rows
    let preparedJwe = "";
    decryptSpy.mockClear();
    for (let i = 0; i < 10; i++) {
      preparedJwe =
        scopedType.convertToDatabaseValue("same", mockPlatform) ?? "";
      expect(scopedType.compareValues(externalJwe1, preparedJwe)).toBe(true);
      expect(scopedType.compareValues(preparedJwe, externalJwe1)).toBe(true);
    }
    expect(scopedType.convertToJSValue(externalJwe1)).toBe("same");
    expect(scopedType.convertToJSValue(externalJwe2)).toBe("other");
    expect(decryptSpy).not.toHaveBeenCalled();

    // Hydrating a 3rd external row evicts LRU hydrated entry (externalJwe1 was read before externalJwe2)
    expect(scopedType.convertToJSValue(externalJwe3)).toBe("third");
    expect(decryptSpy).toHaveBeenCalledTimes(1);
    expect(scopedType.convertToJSValue(externalJwe1)).toBe("same");
    expect(decryptSpy).toHaveBeenCalledTimes(2);

    // Oversize payloads (>16 KB JWE) bypass the cache without error
    const largePlaintext = "x".repeat(13_000);
    const largeJwe = scopedType.convertToDatabaseValue(
      largePlaintext,
      mockPlatform,
    );
    expect(largeJwe).toBeDefined();
    decryptSpy.mockClear();
    expect(scopedType.convertToJSValue(largeJwe)).toBe(largePlaintext);
    expect(decryptSpy).toHaveBeenCalledTimes(1);

    // Zero-capacity cache still works without retaining entries
    const uncachedType = new EncryptedType("user:ssn", 0);
    const uncachedJwe = uncachedType.convertToDatabaseValue("v", mockPlatform);
    decryptSpy.mockClear();
    expect(uncachedType.convertToJSValue(uncachedJwe)).toBe("v");
    expect(decryptSpy).toHaveBeenCalledTimes(1);

    // Standard comparison branches (identical ref, nullish, wrong scope, malformed)
    const wrongScope = rootType.convertToDatabaseValue("same", mockPlatform);
    expect(scopedType.compareValues(preparedJwe, preparedJwe)).toBe(true);
    expect(scopedType.compareValues(null, null)).toBe(true);
    expect(scopedType.compareValues(preparedJwe, null)).toBe(false);
    expect(scopedType.compareValues(undefined, preparedJwe)).toBe(false);
    expect(scopedType.compareValues(preparedJwe, externalJwe2)).toBe(false);
    expect(scopedType.compareValues(preparedJwe, wrongScope)).toBe(false);
    expect(scopedType.compareValues("not-a-jwe", preparedJwe)).toBe(false);

    // Rotating CryptService.init() invalidates cached plaintexts from the previous service instance
    CryptService.init(ROTATED_SECRET);
    expect(() => scopedType.convertToJSValue(externalJwe1)).toThrow();
  });

  it("always resolves SQL column type to unbounded text", () => {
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
  });
});
