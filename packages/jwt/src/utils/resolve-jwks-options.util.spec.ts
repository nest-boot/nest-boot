import { IS_PUBLIC_KEY } from "@nest-boot/common";
import { SetMetadata } from "@nestjs/common";

import { resolveJwksOptions } from "./resolve-jwks-options.util.js";

describe("resolveJwksOptions", () => {
  it("applies default path, @Public() decorator, Ed25519 algorithm, and 30-day windows", () => {
    const resolved = resolveJwksOptions();

    expect(resolved.path).toBe("/.well-known/jwks.json");
    expect(resolved.alg).toBe("Ed25519");
    expect(resolved.rotationInterval).toBe(60 * 60 * 24 * 30);
    expect(resolved.gracePeriod).toBe(60 * 60 * 24 * 30);
    expect(resolved.decorators).toHaveLength(1);

    class TargetController {}
    for (const decorator of resolved.decorators) {
      decorator(TargetController);
    }
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, TargetController)).toBe(true);
  });

  it("preserves explicit valid overrides including gracePeriod: 0 and empty decorators", () => {
    const customDecorator = SetMetadata("custom", true);

    expect(
      resolveJwksOptions({
        path: "/keys/public.json",
        decorators: [customDecorator],
        alg: "ES256",
        rotationInterval: 60,
        gracePeriod: 0,
      }),
    ).toEqual({
      path: "/keys/public.json",
      decorators: [customDecorator],
      alg: "ES256",
      rotationInterval: 60,
      gracePeriod: 0,
    });
    expect(resolveJwksOptions({ decorators: [] }).decorators).toEqual([]);
  });

  it("rejects invalid paths, decorators, algorithms, rotation intervals, and grace periods", () => {
    for (const badPath of [
      "relative/path",
      " /.well-known/jwks.json",
      "/.well-known/../jwks.json",
      "/.well-known/./jwks.json",
    ]) {
      expect(() => resolveJwksOptions({ path: badPath })).toThrow(
        "JWKS path must be a literal absolute path",
      );
    }

    expect(() =>
      resolveJwksOptions({ decorators: "bad" as unknown as ClassDecorator[] }),
    ).toThrow("JWKS decorators must be an array of class decorators");
    expect(() => resolveJwksOptions({ decorators: ["bad" as never] })).toThrow(
      "JWKS decorators must be an array of class decorators",
    );
    expect(() => resolveJwksOptions({ alg: "RS256" as never })).toThrow(
      "JWKS alg must be Ed25519, ES256, or ES512",
    );
    expect(() => resolveJwksOptions({ rotationInterval: 0 })).toThrow(
      "JWKS rotationInterval must be a positive number of seconds",
    );
    expect(() => resolveJwksOptions({ gracePeriod: -1 })).toThrow(
      "JWKS gracePeriod must be a non-negative number of seconds",
    );
  });
});
