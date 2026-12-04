import { runInNewContext } from "vm";

import { RequestContext } from "./request-context.js";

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

      await RequestContext.run(context, () => {
        RequestContext.alias(BaseProvider, ApplicationProvider);
        RequestContext.set(BaseProvider, provider);

        expect(RequestContext.get(BaseProvider)).toBe(provider);
        expect(RequestContext.get(ApplicationProvider)).toBe(provider);

        RequestContext.unalias(BaseProvider);

        expect(RequestContext.get(BaseProvider)).toBeUndefined();
      });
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

    it("redirects writes through an alias", () => {
      const context = new RequestContext({ type: "test" });
      const provider = new ApplicationProvider();

      context.alias(BaseProvider, ApplicationProvider);
      context.set(BaseProvider, provider);

      expect(context.get(BaseProvider)).toBe(provider);
      expect(context.get(ApplicationProvider)).toBe(provider);
    });

    it("resolves dependencies through the canonical token", () => {
      const provider = new ApplicationProvider();
      const dependencyResolver = vi.fn((token) =>
        token === ApplicationProvider ? provider : undefined,
      );
      const context = new RequestContext({
        dependencyResolver,
        type: "test",
      });

      context.alias(BaseProvider, ApplicationProvider);

      expect(context.get(BaseProvider)).toBe(provider);
      expect(dependencyResolver).toHaveBeenCalledTimes(1);
      expect(dependencyResolver).toHaveBeenCalledWith(ApplicationProvider);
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

      await RequestContext.run(context, () => {
        RequestContext.set(AbstractProvider, abstractProvider);
        expect(
          RequestContext.getOrSet(functionValueToken, functionProvider),
        ).toBe(functionProvider);
      });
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

  it("preserves a local explicit null value before dependency resolution", () => {
    const dependencyResolver = vi.fn(() => new Provider());
    const context = new RequestContext({
      dependencyResolver,
      type: "test",
    });

    context.set<Provider | null>(Provider, null);

    expect(context.get<Provider | null>(Provider)).toBeNull();
    expect(context.getOrThrow<Provider | null>(Provider)).toBeNull();
    expect(dependencyResolver).not.toHaveBeenCalled();
  });

  it("preserves a parent explicit null value before dependency resolution", () => {
    const dependencyResolver = vi.fn(() => new Provider());
    const parent = new RequestContext({ type: "test" });
    const child = new RequestContext({
      dependencyResolver,
      parent,
      type: "test",
    });

    parent.set<Provider | null>(Provider, null);

    expect(child.get<Provider | null>(Provider)).toBeNull();
    expect(child.getOrThrow<Provider | null>(Provider)).toBeNull();
    expect(dependencyResolver).not.toHaveBeenCalled();
  });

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

    await RequestContext.run(context, () => {
      expect(() => {
        RequestContext.set(Provider, undefined as never);
      }).toThrow(TypeError);

      expect(() => {
        RequestContext.getOrSet(Provider, undefined as never);
      }).toThrow(TypeError);
    });
  });

  describe("getOrThrow", () => {
    class BaseProvider {}
    class ApplicationProvider extends BaseProvider {}

    it("returns stored, inherited, aliased, and dependency-resolved values", async () => {
      const resolved = new Provider();
      const dependencyResolver = vi.fn((token) =>
        token === Provider ? resolved : undefined,
      );
      const parent = new RequestContext({
        dependencyResolver,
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

      await RequestContext.run(child, () => {
        expect(RequestContext.getOrThrow<number>("count")).toBe(0);
        expect(RequestContext.getOrThrow(BaseProvider)).toBe(appProvider);
        expect(RequestContext.getOrThrow(Provider)).toBe(resolved);
      });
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

      await RequestContext.run(context, () => {
        expect(() => RequestContext.getOrThrow("missing", customError)).toThrow(
          customError,
        );
        expect(() =>
          RequestContext.getOrThrow("missing", errorFactory),
        ).toThrow(factoryError);
      });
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

      await RequestContext.run(context, () => {
        try {
          RequestContext.getOrThrow("missing", crossRealmError);
          expect.unreachable("Expected RequestContext.getOrThrow to throw");
        } catch (caught) {
          expect(caught).toBe(crossRealmError);
        }
      });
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

      await RequestContext.run(context, () => {
        RequestContext.delete(Provider);
        expect(RequestContext.get(Provider)).toBeUndefined();
      });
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

      await RequestContext.run(child, () => {
        RequestContext.reset(Provider);
        expect(RequestContext.get(Provider)).toBe(parentProvider);
      });
    });

    it("shadows dependency resolution on delete and restores it on reset", () => {
      const resolved = new Provider();
      const dependencyResolver = vi.fn(() => resolved);
      const context = new RequestContext({
        dependencyResolver,
        type: "test",
      });

      context.delete(Provider);

      expect(context.get(Provider)).toBeUndefined();
      expect(dependencyResolver).not.toHaveBeenCalled();

      context.reset(Provider);

      expect(context.get(Provider)).toBe(resolved);
      expect(dependencyResolver).toHaveBeenCalledTimes(1);
    });

    it("propagates parent deletion to child contexts even when child has a dependency resolver", () => {
      const resolved = new Provider();
      const childProvider = new Provider();
      const dependencyResolver = vi.fn(() => resolved);
      const parent = new RequestContext({ type: "test" });
      const child = new RequestContext({
        dependencyResolver,
        parent,
        type: "test",
      });

      parent.delete(Provider);

      expect(child.get(Provider)).toBeUndefined();
      expect(dependencyResolver).not.toHaveBeenCalled();

      child.set(Provider, childProvider);
      expect(child.get(Provider)).toBe(childProvider);

      child.reset(Provider);
      expect(child.get(Provider)).toBeUndefined();
      expect(dependencyResolver).not.toHaveBeenCalled();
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
    const dependencyResolver = vi.fn(() => provider);
    const parent = new RequestContext({
      dependencyResolver,
      type: "test",
    });
    const child = new RequestContext({ parent, type: "test" });

    expect(child.get(Provider)).toBe(provider);
    expect(dependencyResolver).toHaveBeenCalledWith(Provider);
  });

  it("uses its own dependency resolver after an empty parent context", () => {
    const provider = new Provider();
    const dependencyResolver = vi.fn(() => provider);
    const parent = new RequestContext({ type: "test" });
    const child = new RequestContext({
      dependencyResolver,
      parent,
      type: "test",
    });

    expect(child.get(Provider)).toBe(provider);
    expect(dependencyResolver).toHaveBeenCalledWith(Provider);
  });
});
