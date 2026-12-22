import type { GraphQLContext } from "@nest-boot/graphql";
import { RedisModule } from "@nest-boot/redis";
import { Module } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { Redis } from "ioredis";

import {
  GraphQLRateLimitDriver,
  MemoryGraphQLRateLimitDriver,
  RedisGraphQLRateLimitDriver,
} from "./drivers/index.js";
import { MODULE_OPTIONS_TOKEN } from "./graphql-rate-limit.constants.js";
import { GraphQLRateLimitModule } from "./graphql-rate-limit.module.js";
import { GraphQLRateLimitPlugin } from "./graphql-rate-limit.plugin.js";
import type { GraphQLRateLimitOptions } from "./interfaces/index.js";

describe("GraphQLRateLimitModule", () => {
  beforeEach(() => {
    vi.stubEnv("REDIS_URL", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ["maxCost", Number.MAX_SAFE_INTEGER + 1],
    ["maxCost", -1],
    ["defaultCost", 0.5],
    ["defaultCost", Number.NaN],
    ["maximumAvailable", 0],
    ["maximumAvailable", 2.5],
    ["restoreRate", 0],
    ["restoreRate", Infinity],
  ] as const)("rejects %s=%s during registration", async (key, value) => {
    const options = { [key]: value };
    const registration =
      key === "restoreRate"
        ? GraphQLRateLimitModule.forRootAsync({ useFactory: () => options })
        : GraphQLRateLimitModule.forRoot(options);
    await expect(
      Test.createTestingModule({ imports: [registration] }).compile(),
    ).rejects.toThrow(key);
  });

  it("allows zero costs and a bucket that restores one point per second", async () => {
    const options = {
      maxCost: 0,
      defaultCost: 0,
      maximumAvailable: 1,
      restoreRate: 1,
    };
    const module = await Test.createTestingModule({
      imports: [GraphQLRateLimitModule.forRoot(options)],
    }).compile();
    try {
      expect(module.get(MODULE_OPTIONS_TOKEN)).toMatchObject(options);
    } finally {
      await module.close();
    }
  });

  it.each(["direct", "sync", "async"] as const)(
    "reuses RedisModule's client with %s registration and closes it once",
    async (registration) => {
      const redis = {
        defineCommand: vi.fn(),
        GRAPHQL_RATE_LIMIT_ADJUST: vi.fn().mockResolvedValue([null, "40"]),
        quit: vi.fn().mockResolvedValue("OK"),
      };
      const rateLimitModule =
        registration === "sync"
          ? GraphQLRateLimitModule.forRoot()
          : registration === "async"
            ? GraphQLRateLimitModule.forRootAsync({ useFactory: () => ({}) })
            : GraphQLRateLimitModule;
      const moduleRef = await Test.createTestingModule({
        imports: [RedisModule, rateLimitModule],
      })
        .overrideProvider(Redis)
        .useValue(redis)
        .overrideProvider(GraphQLRateLimitPlugin)
        .useValue({})
        .compile();

      try {
        const driver = moduleRef.get(GraphQLRateLimitDriver);
        expect(driver).toBeInstanceOf(RedisGraphQLRateLimitDriver);
        await expect(
          driver.adjust({
            key: "graphql-rate-limit:client",
            maximumAvailable: 100,
            restoreRate: 5,
            points: -60,
          }),
        ).resolves.toEqual({ blocked: false, currentlyAvailable: 40 });
        expect(redis.GRAPHQL_RATE_LIMIT_ADJUST).toHaveBeenCalledWith(
          "graphql-rate-limit:client",
          100,
          5,
          -60,
        );
        await driver.close();
        expect(redis.quit).not.toHaveBeenCalled();
      } finally {
        await moduleRef.close();
      }

      expect(redis.quit).toHaveBeenCalledTimes(1);
    },
  );

  it("supports direct non-dynamic registration with memory by default", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [GraphQLRateLimitModule],
    })
      .overrideProvider(GraphQLRateLimitPlugin)
      .useValue({})
      .compile();

    try {
      expect(moduleRef.get(GraphQLRateLimitDriver)).toBeInstanceOf(
        MemoryGraphQLRateLimitDriver,
      );

      const options =
        moduleRef.get<GraphQLRateLimitOptions>(MODULE_OPTIONS_TOKEN);
      expect(options).toMatchObject({
        maxCost: 1000,
        maximumAvailable: 2000,
        restoreRate: 100,
      });
      const createContext = (ips: string[], ip?: string): GraphQLContext =>
        ({
          req: { ips, ip },
        }) as unknown as GraphQLContext;

      expect(
        options.getId(createContext(["proxy-client"], "direct-client")),
      ).toBe("proxy-client");
      expect(options.getId(createContext([], "direct-client"))).toBe(
        "direct-client",
      );
      expect(() => options.getId(createContext([]))).toThrow(
        "Unable to determine client IP address for rate limiting",
      );
    } finally {
      await moduleRef.close();
    }
  });

  it.each(["forRoot", "forRootAsync"] as const)(
    "registers and closes a custom driver supplied via %s",
    async (mode) => {
      const close = vi.fn();
      const customDriver = {
        adjust: vi.fn(),
        close,
      } satisfies GraphQLRateLimitDriver;
      const moduleRef = await Test.createTestingModule({
        imports: [
          mode === "forRoot"
            ? GraphQLRateLimitModule.forRoot({ driver: customDriver })
            : GraphQLRateLimitModule.forRootAsync({
                useFactory: () => ({ driver: customDriver }),
              }),
        ],
      })
        .overrideProvider(GraphQLRateLimitPlugin)
        .useValue({})
        .compile();

      let closed = false;
      try {
        expect(moduleRef.get(GraphQLRateLimitDriver)).toBe(customDriver);
        await moduleRef.close();
        closed = true;
        expect(close).toHaveBeenCalledTimes(1);
      } finally {
        if (!closed) {
          await moduleRef.close();
        }
      }
    },
  );

  it("ignores private Redis providers in unrelated feature modules", async () => {
    const privateRedis = {
      defineCommand: vi.fn(),
      quit: vi.fn(),
    };

    @Module({
      providers: [{ provide: Redis, useValue: privateRedis }],
    })
    class PrivateRedisFeatureModule {}

    const moduleRef = await Test.createTestingModule({
      imports: [PrivateRedisFeatureModule, GraphQLRateLimitModule],
    })
      .overrideProvider(GraphQLRateLimitPlugin)
      .useValue({})
      .compile();

    try {
      expect(moduleRef.get(GraphQLRateLimitDriver)).toBeInstanceOf(
        MemoryGraphQLRateLimitDriver,
      );
      expect(privateRedis.defineCommand).not.toHaveBeenCalled();
    } finally {
      await moduleRef.close();
    }
  });
});
