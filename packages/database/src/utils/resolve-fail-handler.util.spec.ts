import { Configuration, EntityManager } from "@mikro-orm/core";
import { NotFoundException } from "@nestjs/common";

import { resolveFailHandler } from "./resolve-fail-handler.util.js";

interface MockFailHandlers {
  findOneOrFailHandler?: (entityName: string, where: unknown) => Error;
  findExactlyOneOrFailHandler?: (entityName: string, where: unknown) => Error;
}

/**
 * Creates a minimal mocked EntityManager carrying an optional `config.get` lookup.
 * @param handlers - Configured fail handler overrides keyed by MikroORM setting name.
 * @returns Mocked EntityManager instance.
 */
function createMockEm(handlers?: MockFailHandlers): EntityManager {
  if (!handlers) {
    return {} as unknown as EntityManager;
  }
  return {
    config: {
      get: (key: "findOneOrFailHandler" | "findExactlyOneOrFailHandler") =>
        handlers[key],
    },
  } as unknown as EntityManager;
}

describe("resolveFailHandler", () => {
  it("prefers an explicit per-call failHandler over configured and default handlers", () => {
    const customCallError = new Error("call-specific");
    const globalHandler = vi.fn(() => new Error("global"));
    const em = createMockEm({ findOneOrFailHandler: globalHandler });

    const resolved = resolveFailHandler(em, em, () => customCallError);
    expect(resolved("user", { id: "1" })).toBe(customCallError);
    expect(globalHandler).not.toHaveBeenCalled();
  });

  it("honors a custom global findOneOrFailHandler or findExactlyOneOrFailHandler configured on EntityManager", () => {
    const globalError = new Error("custom-global");
    const strictError = new Error("custom-strict");
    const rootEm = createMockEm({ findOneOrFailHandler: () => globalError });
    const contextEm = createMockEm({
      findExactlyOneOrFailHandler: () => strictError,
    });

    expect(resolveFailHandler(rootEm, createMockEm())("user", {})).toBe(
      globalError,
    );
    expect(
      resolveFailHandler(rootEm, contextEm, undefined, true)("user", {}),
    ).toBe(strictError);
  });

  it("falls back to NestJS NotFoundException when EntityManager uses built-in MikroORM defaults or lacks config", () => {
    const defaultCfg = new Configuration({}, false);
    const defaultHandler = defaultCfg.get(
      "findOneOrFailHandler",
    ) as unknown as (entityName: string, where: unknown) => Error;
    const defaultStrictHandler = defaultCfg.get(
      "findExactlyOneOrFailHandler",
    ) as unknown as (entityName: string, where: unknown) => Error;
    const mikroDefaultEm = createMockEm({
      findOneOrFailHandler: defaultHandler,
      findExactlyOneOrFailHandler: defaultStrictHandler,
    });
    const unconfiguredEm = createMockEm();

    for (const [em, strict] of [
      [mikroDefaultEm, false],
      [mikroDefaultEm, true],
      [unconfiguredEm, false],
      [unconfiguredEm, true],
    ] as const) {
      const error = resolveFailHandler(em, em, undefined, strict)("user", {});
      expect(error).toBeInstanceOf(NotFoundException);
      expect(error.message).toBe("User not found");
    }
  });
});
