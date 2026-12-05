import { deriveKey } from "./derive-key.util.js";

const encoder = new TextEncoder();

describe("deriveKey", () => {
  it("produces 32-byte HKDF-SHA256 keys matching WebCrypto under crypt and crypt:<context> domains", async () => {
    const secret = "myTestSecretThatIsAtLeast32Chars!";
    const secretBytes = encoder.encode(secret);
    const ikmKey = await crypto.subtle.importKey(
      "raw",
      secretBytes,
      "HKDF",
      false,
      ["deriveBits"],
    );

    const cases: [context: string | undefined, expectedInfo: string][] = [
      [undefined, "crypt"],
      ["jwt", "crypt:jwt"],
      ["user:ssn", "crypt:user:ssn"],
    ];

    for (const [context, expectedInfo] of cases) {
      const expected = new Uint8Array(
        await crypto.subtle.deriveBits(
          {
            name: "HKDF",
            hash: "SHA-256",
            salt: new Uint8Array(0),
            info: encoder.encode(expectedInfo),
          },
          ikmKey,
          256,
        ),
      );
      const fromString = deriveKey(secret, context);
      const fromBytes = deriveKey(secretBytes, context);
      expect(fromString).toHaveLength(32);
      expect(fromString).toEqual(expected);
      expect(fromBytes).toEqual(expected);
    }

    const emptyInfoBits = new Uint8Array(
      await crypto.subtle.deriveBits(
        {
          name: "HKDF",
          hash: "SHA-256",
          salt: new Uint8Array(0),
          info: new Uint8Array(0),
        },
        ikmKey,
        256,
      ),
    );
    expect(deriveKey(secret)).not.toEqual(emptyInfoBits);
    expect(deriveKey(secret, "jwt")).not.toEqual(
      deriveKey("anotherSecretThatIsAtLeast32Char!", "jwt"),
    );
  });

  it.each(["", "   ", null as unknown as string])(
    "rejects invalid context %j",
    (context) => {
      expect(() => deriveKey("my-secret", context)).toThrow(
        "Crypt context must be a non-empty string.",
      );
    },
  );
});
