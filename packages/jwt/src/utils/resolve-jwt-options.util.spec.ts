import { createConfigStub } from "../../../config/test/fixtures/create-config-stub.mjs";
import { resolveJwtOptions } from "./resolve-jwt-options.util.js";

describe("resolveJwtOptions", () => {
  it("applies Ed25519 algorithm, 30-day windows, and APP_URL fallback by default", () => {
    expect(
      resolveJwtOptions(
        undefined,
        createConfigStub({ APP_URL: "http://app.example" }),
      ),
    ).toEqual({
      issuer: "http://app.example",
      alg: "Ed25519",
      rotationInterval: 60 * 60 * 24 * 30,
      gracePeriod: 60 * 60 * 24 * 30,
    });
  });

  it("preserves explicit valid overrides including gracePeriod: 0", () => {
    expect(
      resolveJwtOptions(
        {
          issuer: "http://custom.example",
          alg: "ES256",
          rotationInterval: 60,
          gracePeriod: 0,
        },
        createConfigStub({ APP_URL: "http://ignored.example" }),
      ),
    ).toEqual({
      issuer: "http://custom.example",
      alg: "ES256",
      rotationInterval: 60,
      gracePeriod: 0,
    });
  });

  it("rejects invalid algorithms, rotation intervals, and grace periods", () => {
    const config = createConfigStub();
    expect(() => resolveJwtOptions({ alg: "RS256" as never }, config)).toThrow(
      "JWKS alg must be Ed25519, ES256, or ES512",
    );
    expect(() => resolveJwtOptions({ rotationInterval: 0 }, config)).toThrow(
      "JWKS rotationInterval must be a positive number of seconds",
    );
    expect(() => resolveJwtOptions({ gracePeriod: -1 }, config)).toThrow(
      "JWKS gracePeriod must be a non-negative number of seconds",
    );
  });
});
