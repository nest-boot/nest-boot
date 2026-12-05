import { Mastra } from "@mastra/core/mastra";
import { AuthAbility } from "@nest-boot/auth";
import { RequestContext } from "@nest-boot/request-context";
import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  SetMetadata,
} from "@nestjs/common";

import { DEFAULT_MASTRA_SERVER_PREFIX } from "../mastra.constants.js";
import { resolveMastraControllerOptions } from "./resolve-mastra-controller-options.util.js";

describe("resolveMastraControllerOptions", () => {
  it("defaults to disabled, /api/mastra, and @GuardAuthorize('manage', Mastra)", async () => {
    const resolved = resolveMastraControllerOptions();
    expect(resolved.enabled).toBe(false);
    expect(resolved.path).toBe(DEFAULT_MASTRA_SERVER_PREFIX);
    expect(resolved.decorators).toHaveLength(1);

    class TestController {}
    for (const decorator of resolved.decorators) {
      decorator(TestController);
    }

    const guards = Reflect.getMetadata(
      "__guards__",
      TestController,
    ) as CanActivate[];
    expect(guards).toHaveLength(1);
    expect(typeof guards[0]?.canActivate).toBe("function");

    const executionContext = {} as ExecutionContext;
    expect(() => guards[0].canActivate(executionContext)).toThrow(
      ForbiddenException,
    );

    const allowed = await RequestContext.run(
      (ctx) => {
        ctx.set(
          AuthAbility,
          new AuthAbility([{ action: "manage", subject: Mastra }]),
        );
        return guards[0].canActivate(executionContext);
      },
      { type: "http" },
    );
    expect(allowed).toBe(true);
  });

  it("supports custom prefix and custom or empty decorators", () => {
    const decorator = SetMetadata("mastra-custom", true);
    expect(
      resolveMastraControllerOptions({
        prefix: "/custom/mastra",
        decorators: [decorator],
      }),
    ).toEqual({
      enabled: true,
      path: "/custom/mastra",
      decorators: [decorator],
    });
    expect(resolveMastraControllerOptions({ decorators: [] })).toEqual({
      enabled: true,
      path: DEFAULT_MASTRA_SERVER_PREFIX,
      decorators: [],
    });
  });

  it("rejects non-function entries in server.decorators", () => {
    expect(() =>
      resolveMastraControllerOptions({
        decorators: ["bad" as unknown as ClassDecorator],
      }),
    ).toThrow("Mastra server.decorators must be an array of class decorators");
  });
});
