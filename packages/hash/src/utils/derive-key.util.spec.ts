import { deriveKey } from "./derive-key.util.js";

const encoder = new TextEncoder();

describe("deriveKey", () => {
  it("produces 32-byte HKDF-SHA256 buffers matching WebCrypto under hash and hash:<context> domains", async () => {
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
      [undefined, "hash"],
      ["password", "hash:password"],
      ["user:pin", "hash:user:pin"],
    ];

    for (const [context, expectedInfo] of cases) {
      const expected = Buffer.from(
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
      expect(Buffer.isBuffer(fromString)).toBe(true);
      expect(fromString).toHaveLength(32);
      expect(fromString).toEqual(expected);
      expect(fromBytes).toEqual(expected);
    }

    const cryptDomainBits = Buffer.from(
      await crypto.subtle.deriveBits(
        {
          name: "HKDF",
          hash: "SHA-256",
          salt: new Uint8Array(0),
          info: encoder.encode("crypt"),
        },
        ikmKey,
        256,
      ),
    );
    expect(deriveKey(secret)).not.toEqual(cryptDomainBits);
    expect(deriveKey(secret, "user:pin")).not.toEqual(
      deriveKey("anotherSecretThatIsAtLeast32Char!", "user:pin"),
    );
  });

  it.each(["", "   ", null as unknown as string])(
    "rejects invalid context %j",
    (context) => {
      expect(() => deriveKey("my-secret", context)).toThrow(
        "Hash context must be a non-empty string.",
      );
    },
  );
});
