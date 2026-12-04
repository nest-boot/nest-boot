import { expectTypeOf } from "vitest";

import { RequestContext } from "./request-context.js";
import type { RequestContextToken } from "./types/request-context-token.type.js";

class Provider {
  readonly id = "provider";
}

abstract class AbstractProvider {
  abstract readonly name: string;
}

describe("RequestContext type contracts", () => {
  it("types getOrThrow as non-undefined while preserving explicit null types", () => {
    const ctx = new RequestContext({ type: "test" });

    expectTypeOf(ctx.getOrThrow(Provider)).toEqualTypeOf<Provider>();
    expectTypeOf(
      ctx.getOrThrow(AbstractProvider),
    ).toEqualTypeOf<AbstractProvider>();
    expectTypeOf(ctx.getOrThrow<number>("userId")).toEqualTypeOf<number>();
    expectTypeOf(
      ctx.getOrThrow<Provider | null>(Provider),
    ).toEqualTypeOf<Provider | null>();
    expectTypeOf(
      ctx.getOrThrow<Provider | undefined>(Provider),
    ).toEqualTypeOf<Provider>();

    expectTypeOf(RequestContext.getOrThrow(Provider)).toEqualTypeOf<Provider>();
    expectTypeOf(
      RequestContext.getOrThrow<Provider | null>(Provider),
    ).toEqualTypeOf<Provider | null>();
  });

  it("rejects undefined values in set and getOrSet while allowing null", () => {
    const ctx = new RequestContext({ type: "test" });
    const provider = new Provider();

    ctx.set(Provider, provider);
    ctx.set<Provider | null>(Provider, null);
    ctx.set("nullable", null);
    ctx.set("count", 0);

    RequestContext.set(Provider, provider);
    RequestContext.set<Provider | null>(Provider, null);

    let count = 0;
    count += 1;

    expectTypeOf(ctx.getOrSet(Provider, provider)).toEqualTypeOf<Provider>();
    expectTypeOf(
      RequestContext.getOrSet(Provider, provider),
    ).toEqualTypeOf<Provider>();
    expectTypeOf(ctx.getOrSet<number>("count", 0)).toEqualTypeOf<number>();
    expectTypeOf(ctx.getOrSet("count", count)).toEqualTypeOf<number>();
    expectTypeOf(
      ctx.getOrSet<Provider | null>(Provider, null),
    ).toEqualTypeOf<Provider | null>();

    const maybeCount = 1 as number | undefined;
    const unknownValue: unknown = "value";
    type VoidResult = ReturnType<() => void>;

    // @ts-expect-error null is not allowed for a class token without an explicit nullable type parameter
    ctx.set(Provider, null);

    // @ts-expect-error undefined is not allowed in set()
    ctx.set(Provider, undefined);

    // @ts-expect-error undefined is not allowed in set()
    ctx.set("key", undefined);

    // @ts-expect-error union containing undefined is not allowed in set()
    ctx.set("key", maybeCount);

    // @ts-expect-error undefined is not allowed when T is unknown
    ctx.set<unknown>("key", undefined);

    // @ts-expect-error unknown itself may be undefined
    ctx.set<unknown>("key", unknownValue);

    // @ts-expect-error undefined is not allowed when T is void
    ctx.set<VoidResult>("key", undefined);

    // @ts-expect-error undefined is not allowed in RequestContext.set()
    RequestContext.set(Provider, undefined);

    // @ts-expect-error undefined is not allowed in RequestContext.set() when T is unknown
    RequestContext.set<unknown>("key", undefined);

    // @ts-expect-error undefined is not allowed in getOrSet()
    ctx.getOrSet(Provider, undefined);

    // @ts-expect-error undefined is not allowed in getOrSet() when T is unknown
    ctx.getOrSet<unknown>("key", undefined);

    // @ts-expect-error undefined is not allowed in getOrSet() when T is void
    ctx.getOrSet<VoidResult>("key", undefined);

    // @ts-expect-error undefined is not allowed in RequestContext.getOrSet()
    RequestContext.getOrSet("key", undefined);

    // @ts-expect-error undefined is not allowed in RequestContext.getOrSet() when T is void
    RequestContext.getOrSet<VoidResult>("key", undefined);

    // Broad unknown type still allows defined non-undefined values including null
    ctx.set<unknown>("nullable-unknown", null);
    ctx.set<unknown>("string-unknown", "ok");
    ctx.getOrSet<unknown>("number-unknown", 1);

    // Generic wrappers constrained to defined types remain assignable
    const putObject = <T extends object>(
      token: RequestContextToken<T>,
      value: T,
    ): void => {
      ctx.set<T>(token, value);
      RequestContext.set<T>(token, value);
      ctx.getOrSet<T>(token, value);
      RequestContext.getOrSet<T>(token, value);
    };

    const putNullableObject = <T extends object | null>(
      token: RequestContextToken<T>,
      value: T,
    ): void => {
      ctx.set<T>(token, value);
      RequestContext.set<T>(token, value);
      ctx.getOrSet<T>(token, value);
      RequestContext.getOrSet<T>(token, value);
    };

    putObject(Provider, provider);
    putNullableObject<Provider | null>(Provider, null);
  });

  it("types delete and reset as void operations on any token", () => {
    const ctx = new RequestContext({ type: "test" });

    ctx.delete(Provider);
    ctx.delete("key");
    ctx.delete(Symbol("key"));
    ctx.reset(Provider);
    RequestContext.delete(Provider);
    RequestContext.reset(Provider);

    expectTypeOf(ctx.delete).returns.toBeVoid();
    expectTypeOf(ctx.reset).returns.toBeVoid();
    expectTypeOf(RequestContext.delete).returns.toBeVoid();
    expectTypeOf(RequestContext.reset).returns.toBeVoid();
  });
});
