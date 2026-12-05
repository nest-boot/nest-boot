import { deriveKeySync } from "./derive-key-sync.util.js";

const encoder = new TextEncoder();

describe("deriveKeySync", () => {
  it("produces identical 32-byte HKDF-SHA256 keys to Web Crypto HKDF", async () => {
    const secret = "my-secret";
    const ikmKey = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      "HKDF",
      false,
      ["deriveBits"],
    );

    for (const context of ["", "user:ssn"]) {
      const expected = new Uint8Array(
        await crypto.subtle.deriveBits(
          {
            name: "HKDF",
            hash: "SHA-256",
            salt: new Uint8Array(0),
            info: encoder.encode(context),
          },
          ikmKey,
          256,
        ),
      );
      const actual =
        context === "" ? deriveKeySync(secret) : deriveKeySync(secret, context);
      expect(actual).toHaveLength(32);
      expect(actual).toEqual(expected);
    }
  });
});
