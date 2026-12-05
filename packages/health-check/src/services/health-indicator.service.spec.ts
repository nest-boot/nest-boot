import { Logger } from "@nestjs/common";

import type { HealthIndicatorFunction } from "../types/health-indicator-function.type.js";
import { HealthIndicatorService } from "./health-indicator.service.js";

interface ProbeMetadata {
  indexed: number;
  region: string;
}

describe("HealthIndicatorService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("supports up(), down(), and degraded() with empty, object, and string payloads", () => {
    const service = new HealthIndicatorService();
    const dog = service.check("dog");

    expect(dog.up()).toEqual({ dog: { status: "up" } });
    expect(dog.up({ healthyDogs: 3 })).toEqual({
      dog: { status: "up", healthyDogs: 3 },
    });
    expect(dog.up("all good")).toEqual({
      dog: { status: "up", message: "all good" },
    });

    expect(dog.down({ badboys: 2 })).toEqual({
      dog: { status: "down", badboys: 2 },
    });
    expect(dog.down("database unreachable")).toEqual({
      dog: { status: "down", message: "database unreachable" },
    });

    expect(dog.degraded({ latencyMs: 420 })).toEqual({
      dog: { status: "degraded", latencyMs: 420 },
    });
    expect(dog.degraded("elevated latency")).toEqual({
      dog: { status: "degraded", message: "elevated latency" },
    });

    const typedMeta: ProbeMetadata = { indexed: 10, region: "eu-west-1" };
    const typedCheck: HealthIndicatorFunction = () => dog.up(typedMeta);
    expect(dog.up(typedMeta)).toEqual({
      dog: { status: "up", indexed: 10, region: "eu-west-1" },
    });
    expect(dog.down(typedMeta)).toEqual({
      dog: { status: "down", indexed: 10, region: "eu-west-1" },
    });
    expect(dog.degraded(typedMeta)).toEqual({
      dog: { status: "degraded", indexed: 10, region: "eu-west-1" },
    });
    expect(typeof typedCheck).toBe("function");
  });

  it("rejects reserved status key in manual session payloads", () => {
    const service = new HealthIndicatorService();
    const indicator = service.check("custom");

    expect(() =>
      indicator.up({ status: "down" } as unknown as Record<string, never>),
    ).toThrow(
      '"status" is a reserved key and cannot be used in additional data',
    );
  });

  it("executes attempt() with data builders, strips reserved keys, and omits undefined fields", async () => {
    const service = new HealthIndicatorService();

    const attempt = service
      .check("search")
      .attempt(async () => {
        await Promise.resolve();
        return { count: 5 };
      })
      .withData({ region: "us-east-1", ignored: undefined, status: "down" })
      .withSuccessData((res) => ({
        indexed: res.count,
        responseTime: 999,
        cachedResponse: false,
      }));

    expect(Object.prototype.toString.call(attempt)).toBe(
      "[object HealthCheckAttempt]",
    );

    const settledSpy = vi.fn();
    const result = await attempt.finally(settledSpy);
    expect(settledSpy).toHaveBeenCalledOnce();
    expect(result.search).toMatchObject({
      status: "up",
      region: "us-east-1",
      indexed: 5,
    });
    expect(typeof result.search.responseTime).toBe("number");
    expect(result.search.responseTime).not.toBe(999);
    expect("ignored" in result.search).toBe(false);
    expect("cachedResponse" in result.search).toBe(false);

    const staticMeta: ProbeMetadata = { indexed: 1, region: "ap-east-1" };
    const typedAttemptResult = await service
      .check("typed")
      .attempt(() => 7)
      .withData(staticMeta)
      .withSuccessData({ indexed: 7, region: "ap-east-1" })
      .withFailureData({ indexed: 0, region: "ap-east-1" });
    expect(typedAttemptResult.typed).toMatchObject({
      status: "up",
      indexed: 7,
      region: "ap-east-1",
    });
  });

  it("redacts raw exception messages from both public responses and logs unless sanitized via withFailureData()", async () => {
    const warnSpy = vi
      .spyOn(Logger.prototype, "warn")
      .mockImplementation(() => undefined);
    const service = new HealthIndicatorService();

    const defaultFailure = await service.check("db").attempt(() => {
      throw new Error("postgres://secret@internal-host:5432/app ECONNREFUSED");
    });
    expect(defaultFailure.db).toEqual({
      status: "down",
      responseTime: expect.any(Number) as number,
    });
    expect("message" in defaultFailure.db).toBe(false);
    expect(warnSpy).toHaveBeenLastCalledWith(
      'Health indicator "db" check failed',
    );

    const fromError = await service
      .check("smtp")
      .attempt(() => {
        throw new Error("smtp://secret-pass@mail.internal:587 ECONNREFUSED");
      })
      .withFailureData(() => ({ retryable: true, message: "SMTP unavailable" }))
      .withFailureData(() => {
        throw new Error("secondary mapper failure");
      })
      .catch(() => ({ smtp: { status: "up" as const } }));

    expect(fromError.smtp).toMatchObject({
      status: "down",
      message: "SMTP unavailable",
      retryable: true,
    });
    expect(warnSpy).toHaveBeenLastCalledWith(
      'Health indicator "smtp" check failed: SMTP unavailable',
    );

    const structuredOnly = await service
      .check("cache")
      .attempt(() => {
        throw new Error("redis://:secret@cache.internal:6379 ETIMEDOUT");
      })
      .withFailureData(() => ({ code: "CACHE_DOWN" }));
    expect(structuredOnly.cache).toMatchObject({
      status: "down",
      code: "CACHE_DOWN",
    });
    expect(warnSpy).toHaveBeenLastCalledWith(
      'Health indicator "cache" check failed: {"code":"CACHE_DOWN"}',
    );

    const fromString = await service.check("legacy").attempt(() => {
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- Exercise non-Error throw formatting.
      throw "string failure";
    });
    expect(fromString.legacy).toEqual({
      status: "down",
      responseTime: expect.any(Number) as number,
    });
    expect(warnSpy).toHaveBeenLastCalledWith(
      'Health indicator "legacy" check failed',
    );
  });

  it("enforces withTimeout() in milliseconds and unit strings and aborts the signal", async () => {
    const service = new HealthIndicatorService();
    let aborted = false;

    const result = await service
      .check("upstream")
      .attempt(
        ({ signal }) =>
          new Promise<void>((resolve) => {
            signal.addEventListener("abort", () => {
              aborted = true;
              resolve();
            });
          }),
      )
      .withTimeout("15ms")
      .withFailureData({ timedOut: true });

    expect(aborted).toBe(true);
    expect(result.upstream).toEqual({
      status: "down",
      timedOut: true,
      responseTime: expect.any(Number) as number,
    });
  });

  it("supports degradedAfter() and degradedOnFailure()", async () => {
    const service = new HealthIndicatorService();

    const slow = await service
      .check("slow")
      .attempt(
        () =>
          new Promise<{ ok: boolean }>((resolve) => {
            setTimeout(() => {
              resolve({ ok: true });
            }, 15);
          }),
      )
      .withSuccessData((res) => ({ ok: res.ok }))
      .degradedAfter(5);

    expect(slow.slow).toMatchObject({
      status: "degraded",
      ok: true,
    });

    const nonCritical = await service
      .check("recommendations")
      .attempt(() => {
        throw new Error("upstream unavailable");
      })
      .degradedOnFailure();

    expect(nonCritical.recommendations).toEqual({
      status: "degraded",
      responseTime: expect.any(Number) as number,
    });
  });

  it("ignores raw attempt() return values unless withSuccessData() is used", async () => {
    const service = new HealthIndicatorService();
    const implicit = await service
      .check("db")
      .attempt(() => ({ secretRow: "sensitive" }));

    expect(implicit.db).toEqual({
      status: "up",
      responseTime: expect.any(Number) as number,
    });
  });

  it("caches outcomes for cacheFor() TTL and shares concurrent in-flight runs", async () => {
    const service = new HealthIndicatorService();
    let calls = 0;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });

    const createAttempt = (key = "catalog", ttl = "200ms") =>
      service
        .check(key)
        .attempt(async () => {
          calls += 1;
          await gate;
          return { call: calls };
        })
        .withSuccessData((res) => ({ call: res.call }))
        .cacheFor(ttl);

    const first = createAttempt("catalog", "5ms").execute();
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 15);
    });
    // Even after the nominal 5ms TTL elapsed while `first` is still in flight,
    // a concurrent caller shares the pending run instead of starting a second probe.
    const concurrent = createAttempt("catalog", "200ms").execute();
    release();

    const [firstResult, concurrentResult] = await Promise.all([
      first,
      concurrent,
    ]);
    expect(calls).toBe(1);
    expect(firstResult.catalog.cachedResponse).toBeUndefined();
    expect(concurrentResult.catalog.cachedResponse).toBeUndefined();

    // Wait for `catalog`'s 5ms settled TTL to expire, then run another key to trigger eviction.
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 15);
    });
    const otherHit = await createAttempt("other", "200ms");
    expect(otherHit.other).toMatchObject({ status: "up", call: 2 });

    const cachedOtherHit = await createAttempt("other", "200ms");
    expect(calls).toBe(2);
    expect(cachedOtherHit.other).toMatchObject({
      status: "up",
      call: 2,
      cachedResponse: true,
    });

    await createAttempt("zero-ttl", "0ms");
    await createAttempt("zero-ttl", "0ms");
    expect(calls).toBe(4);
  });

  it("validates duration arguments on withTimeout() and cacheFor()", () => {
    const service = new HealthIndicatorService();

    expect(() =>
      service
        .check("bad")
        .attempt(() => undefined)
        .withTimeout("10years"),
    ).toThrow('Timeout: Invalid duration "10years"');

    expect(() =>
      service
        .check("bad")
        .attempt(() => undefined)
        .withTimeout(-1),
    ).toThrow("Timeout must be a whole number");

    expect(() =>
      service
        .check("bad")
        .attempt(() => undefined)
        .cacheFor(-5),
    ).toThrow("Cache TTL must be 0 or more milliseconds");
  });
});
