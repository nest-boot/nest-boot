import { IS_PUBLIC_KEY } from "@nest-boot/common";
import { SetMetadata } from "@nestjs/common";

import { resolveJwksOptions } from "./resolve-jwks-options.util.js";

describe("resolveJwksOptions", () => {
  it("applies default path and @Public() decorator", () => {
    const resolved = resolveJwksOptions();

    expect(resolved.path).toBe("/.well-known/jwks.json");
    expect(resolved.decorators).toHaveLength(1);

    class TargetController {}
    for (const decorator of resolved.decorators) {
      decorator(TargetController);
    }
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, TargetController)).toBe(true);
  });

  it("preserves explicit valid overrides including empty decorators", () => {
    const customDecorator = SetMetadata("custom", true);

    expect(
      resolveJwksOptions({
        path: "/keys/public.json",
        decorators: [customDecorator],
      }),
    ).toEqual({
      path: "/keys/public.json",
      decorators: [customDecorator],
    });
    expect(resolveJwksOptions({ decorators: [] }).decorators).toEqual([]);
  });

  it("rejects invalid paths and decorators", () => {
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
  });
});
