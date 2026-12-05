import { CryptService } from "../services/crypt.service.js";
import { isJwe } from "./is-jwe.util.js";

const encodeHeader = (json: string) =>
  `${Buffer.from(json).toString("base64url")}.b.c.d.e`;

describe("isJwe", () => {
  it("accepts JWE compact tokens with string alg and enc headers", async () => {
    const service = new CryptService("myTestSecretThatIsAtLeast32Chars!");
    expect(isJwe(await service.encrypt("test"))).toBe(true);
    expect(isJwe(encodeHeader('{"alg":"A256GCMKW","enc":"A256GCM"}'))).toBe(
      true,
    );
  });

  it.each([
    ["empty string", ""],
    ["plain text", "hello world"],
    [
      "JWT with 3 parts",
      `${Buffer.from('{"alg":"HS256","typ":"JWT"}').toString("base64url")}.payload.sig`,
    ],
    ["invalid JSON header", "a.b.c.d.e"],
    ["null JSON header", encodeHeader("null")],
    ["primitive JSON header", encodeHeader("123")],
    ["empty header object", encodeHeader("{}")],
    ["missing enc field", encodeHeader('{"alg":"A256GCMKW"}')],
    ["missing alg field", encodeHeader('{"enc":"A256GCM"}')],
    ["non-string alg", encodeHeader('{"alg":123,"enc":"A256GCM"}')],
    ["non-string enc", encodeHeader('{"alg":"A256GCMKW","enc":123}')],
  ])("rejects %s", (_, candidate) => {
    expect(isJwe(candidate)).toBe(false);
  });
});
