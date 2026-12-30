import "reflect-metadata";

import { runInNewContext } from "node:vm";

import type { ModuleRef } from "@nestjs/core";
import { InvalidClassScopeException } from "@nestjs/core/errors/exceptions/invalid-class-scope.exception";
import { UnknownElementException } from "@nestjs/core/errors/exceptions/unknown-element.exception";

import { LANGUAGE, REQUEST, TIMEZONE } from "./request-context.constants.js";
import { RequestContext } from "./request-context.js";
import { RequestContextMiddlewareManager } from "./request-context-middleware.manager.js";

describe("RequestContext", () => {
  class Provider {}

  describe("token aliases", () => {
    class BaseProvider {}
    class ApplicationProvider extends BaseProvider {}
    class AlternativeProvider extends BaseProvider {}
    abstract class AbstractProvider {}
    class ConcreteProvider extends AbstractProvider {}

    it("resolves an instance alias to its canonical token", () => {
      const context = new RequestContext({ type: "test" });
      const provider = new ApplicationProvider();

      context.alias(BaseProvider, ApplicationProvider);
      context.set(ApplicationProvider, provider);

      expect(context.get(BaseProvider)).toBe(provider);
      expect(context.get(ApplicationProvider)).toBe(provider);
    });

    it.each([
      ["string", "provider-alias", "provider"],
      ["symbol", Symbol("provider-alias"), Symbol("provider")],
    ])("supports %s token aliases", (_kind, aliasToken, targetToken) => {
      const context = new RequestContext({ type: "test" });
      const provider = {};

      context.alias(aliasToken, targetToken);
      context.set(aliasToken, provider);

      expect(context.get(aliasToken)).toBe(provider);
      expect(context.get(targetToken)).toBe(provider);
    });

    it("supports static alias registration and cancellation", async () => {
      const context = new RequestContext({ type: "test" });
      const provider = new ApplicationProvider();

      await RequestContext.run(() => {
        RequestContext.alias(BaseProvider, ApplicationProvider);
        RequestContext.set(BaseProvider, provider);

        expect(RequestContext.get(BaseProvider)).toBe(provider);
        expect(RequestContext.get(ApplicationProvider)).toBe(provider);

        RequestContext.unalias(BaseProvider);

        expect(RequestContext.get(BaseProvider)).toBeUndefined();
      }, context);
    });

    it("inherits aliases and allows child target overrides", () => {
      const parentProvider = new ApplicationProvider();
      const childProvider = new ApplicationProvider();
      const parent = new RequestContext({ type: "test" });

      parent.alias(BaseProvider, ApplicationProvider);
      parent.set(ApplicationProvider, parentProvider);

      const child = new RequestContext({ parent, type: "test" });

      expect(child.get(BaseProvider)).toBe(parentProvider);

      child.set(BaseProvider, childProvider);

      expect(child.get(BaseProvider)).toBe(childProvider);
      expect(child.get(ApplicationProvider)).toBe(childProvider);
      expect(parent.get(BaseProvider)).toBe(parentProvider);
    });

    it("allows a child to override an inherited alias", () => {
      const applicationProvider = new ApplicationProvider();
      const alternativeProvider = new AlternativeProvider();
      const parent = new RequestContext({ type: "test" });

      parent.alias(BaseProvider, ApplicationProvider);
      parent.set(ApplicationProvider, applicationProvider);

      const child = new RequestContext({ parent, type: "test" });

      child.alias(BaseProvider, AlternativeProvider);
      child.set(AlternativeProvider, alternativeProvider);

      expect(child.get(BaseProvider)).toBe(alternativeProvider);
      expect(parent.get(BaseProvider)).toBe(applicationProvider);
    });

    it("keeps a child alias graph stable when its parent changes later", () => {
      const parent = new RequestContext({ type: "test" });
      const child = new RequestContext({ parent, type: "test" });
      const childProvider = new BaseProvider();
      const parentProvider = new ApplicationProvider();

      child.alias(ApplicationProvider, BaseProvider);
      parent.alias(BaseProvider, ApplicationProvider);

      child.set(ApplicationProvider, childProvider);
      parent.set(BaseProvider, parentProvider);

      expect(child.get(ApplicationProvider)).toBe(childProvider);
      expect(child.get(BaseProvider)).toBe(childProvider);
      expect(parent.get(BaseProvider)).toBe(parentProvider);
      expect(parent.get(ApplicationProvider)).toBe(parentProvider);
    });

    it("keeps inherited aliases after the parent changes later", () => {
      const parent = new RequestContext({ type: "test" });

      parent.alias(BaseProvider, ApplicationProvider);

      const child = new RequestContext({ parent, type: "test" });
      const childProvider = new ApplicationProvider();

      parent.unalias(BaseProvider);
      child.set(BaseProvider, childProvider);

      expect(child.get(BaseProvider)).toBe(childProvider);
      expect(child.get(ApplicationProvider)).toBe(childProvider);
      expect(parent.get(BaseProvider)).toBeUndefined();
    });

    it("resolves alias chains", () => {
      const context = new RequestContext({ type: "test" });
      const provider = new AlternativeProvider();

      context.alias(BaseProvider, ApplicationProvider);
      context.alias(ApplicationProvider, AlternativeProvider);
      context.set(BaseProvider, provider);

      expect(context.get(BaseProvider)).toBe(provider);
      expect(context.get(ApplicationProvider)).toBe(provider);
      expect(context.get(AlternativeProvider)).toBe(provider);
    });

    it("rejects direct and inherited alias cycles", () => {
      const context = new RequestContext({ type: "test" });

      expect(() => {
        context.alias(BaseProvider, BaseProvider);
      }).toThrow(
        "Circular request context alias detected: BaseProvider -> BaseProvider",
      );

      context.alias(BaseProvider, ApplicationProvider);

      expect(() => {
        context.alias(ApplicationProvider, BaseProvider);
      }).toThrow(
        "Circular request context alias detected: ApplicationProvider -> BaseProvider -> ApplicationProvider",
      );

      const provider = new ApplicationProvider();

      context.set(ApplicationProvider, provider);
      expect(context.get(BaseProvider)).toBe(provider);

      const child = new RequestContext({ parent: context, type: "test" });

      expect(() => {
        child.alias(ApplicationProvider, BaseProvider);
      }).toThrow(
        "Circular request context alias detected: ApplicationProvider -> BaseProvider -> ApplicationProvider",
      );
    });

    it.each([
      [
        "string",
        "provider-alias",
        "provider",
        '"provider" -> "provider-alias" -> "provider"',
      ],
      [
        "symbol",
        Symbol("provider-alias"),
        Symbol("provider"),
        "Symbol(provider) -> Symbol(provider-alias) -> Symbol(provider)",
      ],
    ])(
      "formats %s tokens in alias cycle errors",
      (_kind, aliasToken, targetToken, cycle) => {
        const context = new RequestContext({ type: "test" });

        context.alias(aliasToken, targetToken);

        expect(() => {
          context.alias(targetToken, aliasToken);
        }).toThrow(`Circular request context alias detected: ${cycle}`);
      },
    );

    it("restores an existing alias after rejecting its replacement", () => {
      const context = new RequestContext({ type: "test" });
      const provider = new ApplicationProvider();

      context.alias(BaseProvider, ApplicationProvider);
      context.alias(AlternativeProvider, BaseProvider);

      expect(() => {
        context.alias(BaseProvider, AlternativeProvider);
      }).toThrow(
        "Circular request context alias detected: BaseProvider -> AlternativeProvider -> BaseProvider",
      );

      context.set(ApplicationProvider, provider);

      expect(context.get(BaseProvider)).toBe(provider);
      expect(context.get(AlternativeProvider)).toBe(provider);
    });

    it("resolves dependencies through the canonical token", () => {
      const provider = new ApplicationProvider();
      const getProvider = vi.fn((token: unknown) =>
        token === ApplicationProvider ? provider : undefined,
      );
      const moduleRef = {
        get: getProvider,
      } as unknown as ModuleRef;
      const context = new RequestContext({
        moduleRef,
        type: "test",
      });

      context.alias(BaseProvider, ApplicationProvider);

      expect(context.get(BaseProvider)).toBe(provider);
      expect(getProvider).toHaveBeenCalledTimes(1);
      expect(getProvider).toHaveBeenCalledWith(ApplicationProvider, {
        strict: false,
      });
    });

    it("uses an aliased value with getOrSet without overwriting it", () => {
      const context = new RequestContext({ type: "test" });
      const provider = new ApplicationProvider();
      const fallback = new ApplicationProvider();

      context.alias(BaseProvider, ApplicationProvider);
      context.set(ApplicationProvider, provider);

      expect(context.getOrSet(BaseProvider, fallback)).toBe(provider);
      expect(context.get(ApplicationProvider)).toBe(provider);
    });

    it("stores a getOrSet fallback under the canonical token", () => {
      const context = new RequestContext({ type: "test" });
      const provider = new ApplicationProvider();

      context.alias(BaseProvider, ApplicationProvider);

      expect(context.getOrSet(BaseProvider, provider)).toBe(provider);
      expect(context.get(ApplicationProvider)).toBe(provider);
    });

    it("accepts abstract classes and functions in write APIs", async () => {
      const context = new RequestContext({ type: "test" });
      const abstractProvider = new ConcreteProvider();
      const functionProvider = {};
      const functionAliasToken = () => undefined;
      const functionValueToken = () => undefined;

      context.alias(functionAliasToken, AbstractProvider);
      context.set(functionAliasToken, abstractProvider);

      expect(context.get(functionAliasToken)).toBe(abstractProvider);
      expect(context.get(AbstractProvider)).toBe(abstractProvider);

      expect(context.getOrSet(functionValueToken, functionProvider)).toBe(
        functionProvider,
      );

      await RequestContext.run(() => {
        RequestContext.set(AbstractProvider, abstractProvider);
        expect(
          RequestContext.getOrSet(functionValueToken, functionProvider),
        ).toBe(functionProvider);
      }, context);
    });

    it("cancels a local alias and allows it to be registered again", () => {
      const context = new RequestContext({ type: "test" });
      const provider = new ApplicationProvider();

      context.alias(BaseProvider, ApplicationProvider);
      context.set(ApplicationProvider, provider);
      context.unalias(BaseProvider);

      expect(context.get(BaseProvider)).toBeUndefined();

      const directProvider = new BaseProvider();

      context.set(BaseProvider, directProvider);

      expect(context.get(BaseProvider)).toBe(directProvider);
      expect(context.get(ApplicationProvider)).toBe(provider);

      context.alias(BaseProvider, ApplicationProvider);

      expect(context.get(BaseProvider)).toBe(provider);
    });

    it("cancels an inherited alias without modifying the parent", () => {
      const provider = new ApplicationProvider();
      const parent = new RequestContext({ type: "test" });

      parent.alias(BaseProvider, ApplicationProvider);
      parent.set(ApplicationProvider, provider);

      const child = new RequestContext({ parent, type: "test" });

      child.unalias(BaseProvider);

      expect(child.get(BaseProvider)).toBeUndefined();

      const childProvider = new BaseProvider();

      child.set(BaseProvider, childProvider);

      expect(child.get(BaseProvider)).toBe(childProvider);
      expect(parent.get(BaseProvider)).toBe(provider);
    });
  });

  it.each(["local", "parent"] as const)(
    "preserves a %s explicit null value before dependency resolution",
    (scope) => {
      const getProvider = vi.fn(() => new Provider());
      const moduleRef = {
        get: getProvider,
      } as unknown as ModuleRef;
      const parent = new RequestContext({ type: "test" });
      const context =
        scope === "local"
          ? new RequestContext({ moduleRef, type: "test" })
          : new RequestContext({ moduleRef, parent, type: "test" });

      (scope === "local" ? context : parent).set<Provider | null>(
        Provider,
        null,
      );

      expect(context.get<Provider | null>(Provider)).toBeNull();
      expect(context.getOrThrow<Provider | null>(Provider)).toBeNull();
      expect(getProvider).not.toHaveBeenCalled();
    },
  );

  it("rejects undefined values in set and getOrSet", async () => {
    const context = new RequestContext({ type: "test" });
    const existing = new Provider();

    context.set(Provider, existing);

    expect(() => {
      context.set(Provider, undefined as never);
    }).toThrow(TypeError);
    expect(context.get(Provider)).toBe(existing);

    expect(() => {
      context.getOrSet(Provider, undefined as never);
    }).toThrow(TypeError);

    await RequestContext.run(() => {
      expect(() => {
        RequestContext.set(Provider, undefined as never);
      }).toThrow(TypeError);

      expect(() => {
        RequestContext.getOrSet(Provider, undefined as never);
      }).toThrow(TypeError);
    }, context);
  });

  describe("getOrThrow", () => {
    class BaseProvider {}
    class ApplicationProvider extends BaseProvider {}

    it("returns stored, inherited, aliased, and dependency-resolved values", async () => {
      const resolved = new Provider();
      const getProvider = vi.fn((token: unknown) =>
        token === Provider ? resolved : undefined,
      );
      const moduleRef = {
        get: getProvider,
      } as unknown as ModuleRef;
      const parent = new RequestContext({
        moduleRef,
        type: "test",
      });
      const child = new RequestContext({ parent, type: "test" });

      parent.set("count", 0);
      parent.set("flag", false);
      parent.set("empty", "");
      parent.set<string | null>("nullable", null);
      child.alias(BaseProvider, ApplicationProvider);

      const appProvider = new ApplicationProvider();
      child.set(ApplicationProvider, appProvider);

      expect(child.getOrThrow<number>("count")).toBe(0);
      expect(child.getOrThrow<boolean>("flag")).toBe(false);
      expect(child.getOrThrow<string>("empty")).toBe("");
      expect(child.getOrThrow<string | null>("nullable")).toBeNull();
      expect(child.getOrThrow(BaseProvider)).toBe(appProvider);
      expect(child.getOrThrow(Provider)).toBe(resolved);

      await RequestContext.run(() => {
        expect(RequestContext.getOrThrow<number>("count")).toBe(0);
        expect(RequestContext.getOrThrow(BaseProvider)).toBe(appProvider);
        expect(RequestContext.getOrThrow(Provider)).toBe(resolved);
      }, child);
    });

    it.each([
      ["string", "userId", '"userId"'],
      ["symbol", Symbol("userId"), "Symbol(userId)"],
      ["class", Provider, "Provider"],
      ["anonymous function", () => undefined, "(anonymous function)"],
    ])(
      "throws a descriptive error when a %s token is missing",
      (_kind, token, label) => {
        const context = new RequestContext({ type: "test" });

        expect(() => context.getOrThrow(token)).toThrow(
          `Request context value for token ${label} is not set`,
        );
      },
    );

    it("includes the canonical token in the error message when an alias target is missing", () => {
      const context = new RequestContext({ type: "test" });

      context.alias(BaseProvider, ApplicationProvider);

      expect(() => context.getOrThrow(BaseProvider)).toThrow(
        "Request context value for token BaseProvider (resolved to ApplicationProvider) is not set",
      );
    });

    it("supports custom error instances and lazy error factories", async () => {
      const context = new RequestContext({ type: "test" });
      const customError = new RangeError("missing user");
      const factoryError = new RangeError("lazy missing user");
      const errorFactory = vi.fn(() => factoryError);

      expect(() => context.getOrThrow("missing", customError)).toThrow(
        customError,
      );
      expect(() => context.getOrThrow("missing", errorFactory)).toThrow(
        factoryError,
      );
      expect(errorFactory).toHaveBeenCalledTimes(1);

      context.set("present", 42);
      errorFactory.mockClear();

      expect(context.getOrThrow<number>("present", errorFactory)).toBe(42);
      expect(errorFactory).not.toHaveBeenCalled();

      await RequestContext.run(() => {
        expect(() => RequestContext.getOrThrow("missing", customError)).toThrow(
          customError,
        );
        expect(() =>
          RequestContext.getOrThrow("missing", errorFactory),
        ).toThrow(factoryError);
      }, context);
    });

    it("preserves custom errors created in another JavaScript realm", async () => {
      const context = new RequestContext({ type: "test" });
      const crossRealmError = runInNewContext(
        'Object.assign(new Error("cross-realm missing"), { code: "E_MISSING" })',
      ) as Error;

      expect(crossRealmError instanceof Error).toBe(false);

      try {
        context.getOrThrow("missing", crossRealmError);
        expect.unreachable("Expected getOrThrow to throw");
      } catch (caught) {
        expect(caught).toBe(crossRealmError);
      }

      await RequestContext.run(() => {
        try {
          RequestContext.getOrThrow("missing", crossRealmError);
          expect.unreachable("Expected RequestContext.getOrThrow to throw");
        } catch (caught) {
          expect(caught).toBe(crossRealmError);
        }
      }, context);
    });

    it("throws when called statically without an active context", () => {
      const customError = new RangeError("custom");

      expect(() => RequestContext.getOrThrow(Provider, customError)).toThrow(
        "Request context is not active",
      );
    });
  });

  describe("delete and reset", () => {
    class BaseProvider {}
    class ApplicationProvider extends BaseProvider {}

    it("deletes a local value and allows re-setting it later", async () => {
      const context = new RequestContext({ type: "test" });
      const first = new Provider();
      const second = new Provider();

      context.set(Provider, first);
      context.delete(Provider);

      expect(context.get(Provider)).toBeUndefined();
      expect(() => context.getOrThrow(Provider)).toThrow(
        "Request context value for token Provider is not set",
      );
      expect(context.getOrSet(Provider, second)).toBe(second);
      expect(context.get(Provider)).toBe(second);

      await RequestContext.run(() => {
        RequestContext.delete(Provider);
        expect(RequestContext.get(Provider)).toBeUndefined();
      }, context);
    });

    it("shadows parent values on delete and restores inheritance on reset", async () => {
      const parentProvider = new Provider();
      const childProvider = new Provider();
      const parent = new RequestContext({ type: "test" });

      parent.set(Provider, parentProvider);

      const child = new RequestContext({ parent, type: "test" });

      child.delete(Provider);

      expect(child.get(Provider)).toBeUndefined();
      expect(() => child.getOrThrow(Provider)).toThrow(
        "Request context value for token Provider is not set",
      );
      expect(parent.get(Provider)).toBe(parentProvider);

      child.reset(Provider);

      expect(child.get(Provider)).toBe(parentProvider);
      expect(child.getOrThrow(Provider)).toBe(parentProvider);

      child.set(Provider, childProvider);
      expect(child.get(Provider)).toBe(childProvider);

      await RequestContext.run(() => {
        RequestContext.reset(Provider);
        expect(RequestContext.get(Provider)).toBe(parentProvider);
      }, child);
    });

    it("shadows dependency resolution on delete and restores it on reset", () => {
      const resolved = new Provider();
      const getProvider = vi.fn(() => resolved);
      const moduleRef = {
        get: getProvider,
      } as unknown as ModuleRef;
      const context = new RequestContext({
        moduleRef,
        type: "test",
      });

      context.delete(Provider);

      expect(context.get(Provider)).toBeUndefined();
      expect(getProvider).not.toHaveBeenCalled();

      context.reset(Provider);

      expect(context.get(Provider)).toBe(resolved);
      expect(getProvider).toHaveBeenCalledTimes(1);
    });

    it("propagates parent deletion to child contexts even when child has a moduleRef", () => {
      const resolved = new Provider();
      const childProvider = new Provider();
      const getProvider = vi.fn(() => resolved);
      const moduleRef = {
        get: getProvider,
      } as unknown as ModuleRef;
      const parent = new RequestContext({ type: "test" });
      const child = new RequestContext({
        moduleRef,
        parent,
        type: "test",
      });

      parent.delete(Provider);

      expect(child.get(Provider)).toBeUndefined();
      expect(getProvider).not.toHaveBeenCalled();

      child.set(Provider, childProvider);
      expect(child.get(Provider)).toBe(childProvider);

      child.reset(Provider);
      expect(child.get(Provider)).toBeUndefined();
      expect(getProvider).not.toHaveBeenCalled();
    });

    it("resolves token aliases for delete and reset", () => {
      const parentProvider = new ApplicationProvider();
      const parent = new RequestContext({ type: "test" });

      parent.alias(BaseProvider, ApplicationProvider);
      parent.set(ApplicationProvider, parentProvider);

      const child = new RequestContext({ parent, type: "test" });

      child.delete(BaseProvider);

      expect(child.get(BaseProvider)).toBeUndefined();
      expect(child.get(ApplicationProvider)).toBeUndefined();

      child.reset(ApplicationProvider);

      expect(child.get(BaseProvider)).toBe(parentProvider);
      expect(child.get(ApplicationProvider)).toBe(parentProvider);
    });

    it("treats reset as a no-op when the token has no local entry", () => {
      const context = new RequestContext({ type: "test" });

      expect(() => {
        context.reset(Provider);
      }).not.toThrow();
      expect(context.get(Provider)).toBeUndefined();
    });

    it("throws when static delete or reset is called without an active context", () => {
      expect(() => {
        RequestContext.delete(Provider);
      }).toThrow("Request context is not active");

      expect(() => {
        RequestContext.reset(Provider);
      }).toThrow("Request context is not active");
    });
  });

  it("inherits dependency resolution through a parent context", () => {
    const provider = new Provider();
    const getProvider = vi.fn(() => provider);
    const moduleRef = {
      get: getProvider,
    } as unknown as ModuleRef;
    const parent = new RequestContext({
      moduleRef,
      type: "test",
    });
    const child = new RequestContext({ parent });

    expect(child.get(Provider)).toBe(provider);
    expect(getProvider).toHaveBeenCalledWith(Provider, { strict: false });
  });

  it("uses its own moduleRef after an empty parent context", () => {
    const provider = new Provider();
    const getProvider = vi.fn(() => provider);
    const moduleRef = {
      get: getProvider,
    } as unknown as ModuleRef;
    const parent = new RequestContext({ type: "test" });
    const child = new RequestContext({
      moduleRef,
      parent,
    });

    expect(child.get(Provider)).toBe(provider);
    expect(getProvider).toHaveBeenCalledWith(Provider, { strict: false });
  });

  it("prefers child moduleRef over parent moduleRef and falls back when child cannot resolve", () => {
    class FallbackProvider {}

    const parentProvider = new Provider();
    const childProvider = new Provider();
    const fallbackProvider = new FallbackProvider();
    const parentGet = vi.fn((token: unknown) => {
      if (token === Provider) {
        return parentProvider;
      }
      if (token === FallbackProvider) {
        return fallbackProvider;
      }
      throw new UnknownElementException(String(token));
    });
    const childGet = vi.fn((token: unknown) => {
      if (token === Provider) {
        return childProvider;
      }
      throw new UnknownElementException(String(token));
    });
    const parent = new RequestContext({
      moduleRef: { get: parentGet } as unknown as ModuleRef,
      type: "test",
    });
    const child = new RequestContext({
      moduleRef: { get: childGet } as unknown as ModuleRef,
      parent,
    });

    expect(child.get(Provider)).toBe(childProvider);
    expect(parentGet).not.toHaveBeenCalled();

    expect(child.get(FallbackProvider)).toBe(fallbackProvider);
    expect(childGet).toHaveBeenCalledWith(FallbackProvider, { strict: false });
    expect(parentGet).toHaveBeenCalledWith(FallbackProvider, { strict: false });
  });

  it.each([
    new UnknownElementException(Provider.name),
    new InvalidClassScopeException(Provider),
  ])("returns undefined for an unavailable Nest provider", (error) => {
    const moduleRef = {
      get: vi.fn(() => {
        throw error;
      }),
    } as unknown as ModuleRef;
    const context = new RequestContext({ moduleRef, type: "test" });

    expect(context.get(Provider)).toBeUndefined();
  });

  it("rethrows unexpected Nest provider resolution errors", () => {
    const error = new Error("provider initialization failed");
    const moduleRef = {
      get: vi.fn(() => {
        throw error;
      }),
    } as unknown as ModuleRef;
    const context = new RequestContext({ moduleRef, type: "test" });

    expect(() => context.get(Provider)).toThrow(error);
  });

  describe("run", () => {
    let manager: RequestContextMiddlewareManager;
    const moduleRef = {
      get: (token: unknown) =>
        token === RequestContextMiddlewareManager ? manager : undefined,
    } as unknown as ModuleRef;

    beforeEach(() => {
      manager = new RequestContextMiddlewareManager();
    });

    it("throws when called without a parent context and without a type", async () => {
      await expect(RequestContext.run(() => undefined)).rejects.toThrow(
        "Request context type is required without a parent context",
      );
      expect(
        () => new RequestContext({} as unknown as { type: string }),
      ).toThrow("Request context type is required without a parent context");
    });

    it("inherits from the active context by default and skips middlewares", async () => {
      const middleware = vi.fn();
      manager.use("run-inherit-test", (_ctx, next) => {
        middleware();
        return next();
      });

      await RequestContext.run(
        async (parent) => {
          parent.set("shared", "from-parent");
          parent.set("overridden", "parent-value");

          expect(middleware).toHaveBeenCalledTimes(1);

          await RequestContext.run((child) => {
            expect(child).not.toBe(parent);
            expect(child.parent).toBe(parent);
            expect(child.id).toBe(parent.id);
            expect(child.type).toBe(parent.type);
            expect(RequestContext.current()).toBe(child);
            expect(RequestContext.get("shared")).toBe("from-parent");

            RequestContext.set("overridden", "child-value");
            RequestContext.set("child-only", "isolated");

            expect(RequestContext.get("overridden")).toBe("child-value");
            expect(RequestContext.get("child-only")).toBe("isolated");
          });

          expect(middleware).toHaveBeenCalledTimes(1);
          expect(RequestContext.current()).toBe(parent);
          expect(RequestContext.get("overridden")).toBe("parent-value");
          expect(RequestContext.get("child-only")).toBeUndefined();
        },
        { id: "root-id", type: "http", moduleRef },
      );
    });

    it("allows child contexts to override type and id while still inheriting values", async () => {
      await RequestContext.run(
        async (parent) => {
          parent.set("shared", "from-parent");

          await RequestContext.run(
            (child) => {
              expect(child.parent).toBe(parent);
              expect(child.type).toBe("sub-task");
              expect(child.id).toBe("child-id");
              expect(child.get("shared")).toBe("from-parent");
            },
            { id: "child-id", type: "sub-task" },
          );
        },
        { id: "root-id", type: "http", moduleRef },
      );
    });

    it("detaches into a new root context and runs middlewares when parent is null", async () => {
      const seenTypes: string[] = [];
      manager.use("run-detach-test", async (ctx, next) => {
        seenTypes.push(ctx.type);
        return await next();
      });

      await RequestContext.run(
        async (outer) => {
          outer.set("outer-only", "secret");

          await RequestContext.run(() =>
            RequestContext.run(
              (detached) => {
                expect(detached.parent).toBeUndefined();
                expect(detached.id).not.toBe(outer.id);
                expect(detached.type).toBe("job");
                expect(detached.get("outer-only")).toBeUndefined();
              },
              { parent: null, type: "job" },
            ),
          );
        },
        { type: "http", moduleRef },
      );

      expect(seenTypes).toEqual(["http", "job"]);
    });

    it("uses the explicitly selected application for detached work and no middleware for standalone work", async () => {
      const other = new RequestContextMiddlewareManager();
      const otherRef = {
        get: (token: unknown) =>
          token === RequestContextMiddlewareManager ? other : undefined,
      } as unknown as ModuleRef;
      const calls: string[] = [];
      for (const [name, owner] of [
        ["first", manager],
        ["second", other],
      ] as const) {
        owner.use("probe", (_ctx, next) => {
          calls.push(name);
          return next();
        });
      }
      await RequestContext.run(
        () =>
          RequestContext.run(() => calls.push("detached"), {
            parent: null,
            type: "job",
            moduleRef: otherRef,
          }),
        { type: "http", moduleRef },
      );
      await RequestContext.run(() => calls.push("standalone"), { type: "job" });
      expect(calls).toEqual(["first", "second", "detached", "standalone"]);
    });

    it("inherits from a custom parent context when explicitly provided", async () => {
      const middleware = vi.fn();
      manager.use("run-custom-parent-test", (_ctx, next) => {
        middleware();
        return next();
      });

      const customParent = new RequestContext({
        id: "custom-parent-id",
        moduleRef,
        type: "queue",
      });
      customParent.set("source", "custom-parent");

      await RequestContext.run(
        (child) => {
          expect(child.parent).toBe(customParent);
          expect(child.id).toBe("custom-parent-id");
          expect(child.type).toBe("queue");
          expect(child.get("source")).toBe("custom-parent");
        },
        { parent: customParent },
      );

      expect(middleware).not.toHaveBeenCalled();
    });

    it("runs an explicit RequestContext instance directly and skips middlewares when it has a parent", async () => {
      const seenIds: string[] = [];
      manager.use("run-instance-test", async (ctx, next) => {
        seenIds.push(ctx.id);
        return await next();
      });

      const root = new RequestContext({
        id: "explicit-root",
        type: "job",
        moduleRef,
      });
      root.set("preset", "before-middleware");

      await RequestContext.run(async (ctx) => {
        expect(ctx).toBe(root);
        expect(ctx.get("preset")).toBe("before-middleware");

        const child = new RequestContext({ parent: root });
        await RequestContext.run((childCtx) => {
          expect(childCtx).toBe(child);
          expect(childCtx.id).toBe("explicit-root");
          expect(childCtx.type).toBe("job");
          expect(childCtx.get("preset")).toBe("before-middleware");
        }, child);
      }, root);

      expect(seenIds).toEqual(["explicit-root"]);
    });
  });
});

it("uses the runtime defaults without a context and rejects unscoped writes", () => {
  const { locale, timeZone } = Intl.DateTimeFormat().resolvedOptions();
  expect(RequestContext.getLanguage()).toBe(locale);
  expect(RequestContext.getTimezone()).toBe(timeZone);
  expect(RequestContext.getTimezoneOffset()).toBe(
    new Date().getTimezoneOffset(),
  );
  expect(() => {
    RequestContext.setTimezone("UTC");
  }).toThrow("not active");
  expect(() => {
    RequestContext.setLanguage("de");
  }).toThrow("not active");
});

it("isolates language and timezone overrides and derives offsets for each instant", async () => {
  await RequestContext.run(
    async () => {
      RequestContext.setLanguage("zh-Hans");
      RequestContext.setTimezone("Asia/Shanghai");
      expect(RequestContext.get(LANGUAGE)).toBe("zh-Hans");
      expect(RequestContext.get(TIMEZONE)).toBe("Asia/Shanghai");
      await Promise.all(
        ["America/New_York", "UTC"].map((zone) =>
          RequestContext.run(async () => {
            expect(RequestContext.getLanguage()).toBe("zh-Hans");
            expect(RequestContext.getTimezoneOffset()).toBe(-480);
            RequestContext.setTimezone(zone);
            RequestContext.setLanguage("en-US");
            await Promise.resolve();
            expect(RequestContext.getLanguage()).toBe("en-US");
            expect(RequestContext.getTimezone()).toBe(zone);
            expect(
              RequestContext.getTimezoneOffset(new Date("2026-01-01")),
            ).toBe(zone === "UTC" ? 0 : 300);
            expect(
              RequestContext.getTimezoneOffset(new Date("2026-07-01")),
            ).toBe(zone === "UTC" ? 0 : 240);
          }),
        ),
      );
      expect(RequestContext.getLanguage()).toBe("zh-Hans");
      expect(RequestContext.getTimezone()).toBe("Asia/Shanghai");
      RequestContext.setTimezone("Invalid/Timezone");
      expect(RequestContext.getTimezone()).toBe(
        Intl.DateTimeFormat().resolvedOptions().timeZone,
      );
    },
    { type: "queue" },
  );
});

it("prefers a named HTTP zone and lets explicit overrides replace it", async () => {
  await RequestContext.run(
    () => {
      RequestContext.set(REQUEST, {
        headers: { "x-timezone": "Asia/Kathmandu", "x-timezone-offset": "0" },
      });
      expect(RequestContext.getTimezone()).toBe("Asia/Kathmandu");
      expect(RequestContext.getTimezoneOffset()).toBe(-345);
      RequestContext.setTimezone("-00:30");
      expect(RequestContext.getTimezoneOffset()).toBe(30);
    },
    { type: "http" },
  );
});

it("converts a legacy HTTP offset to a fixed timezone before computing the offset", async () => {
  await RequestContext.run(
    () => {
      RequestContext.set(REQUEST, { headers: { "x-timezone-offset": "-480" } });
      expect(RequestContext.getTimezone()).toBe("+08:00");
      expect(RequestContext.getTimezoneOffset()).toBe(-480);
    },
    { type: "http" },
  );
});
