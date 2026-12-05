import { deriveKeySync } from "./derive-key-sync.util.js";

const encoder = new TextEncoder();

describe("deriveKeySync", () => {
  it("produces 32-byte HKDF-SHA256 keys under crypt and crypt:<context> info domains", async () => {
    const secret = "my-secret";
    const ikmKey = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      "HKDF",
      false,
      ["deriveBits"],
    );

    const cases: [context: string | undefined, expectedInfo: string][] = [
      [undefined, "crypt"],
      ["", "crypt"],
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
      const actual =
        context === undefined
          ? deriveKeySync(secret)
          : deriveKeySync(secret, context);
      expect(actual).toHaveLength(32);
      expect(actual).toEqual(expected);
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
    expect(deriveKeySync(secret)).not.toEqual(emptyInfoBits);
  });
});
