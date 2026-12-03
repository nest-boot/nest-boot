import type { DynamicModule } from "@nestjs/common";
import { MODULE_METADATA } from "@nestjs/common/constants";

const { mockRedis, mockRedisInstance } = vi.hoisted(() => {
  const mockRedisInstance = {
    quit: vi.fn(),
  };
  const mockRedis = vi.fn(function Redis() {
    return mockRedisInstance;
  });

  return { mockRedis, mockRedisInstance };
});

vi.mock("ioredis", () => ({
  __esModule: true,
  default: mockRedis,
  Redis: mockRedis,
}));
vi.mock("./utils/load-config-from-env.util.js", () => ({
  loadConfigFromEnv: vi.fn(() => ({
    host: "redis.local",
  })),
}));

import { RedisModule } from "./redis.module.js";
import { MODULE_OPTIONS_TOKEN } from "./redis.module-definition.js";
import { RedisCoreModule } from "./redis-core.module.js";
import { loadConfigFromEnv } from "./utils/load-config-from-env.util.js";

interface RedisProvider {
  provide: unknown;
  useFactory: (options: unknown) => unknown;
}

describe("RedisModule", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should register synchronous and asynchronous options", () => {
    const options = {
      host: "custom.redis",
    };
    const defaultModule = RedisModule.forRoot({});
    const dynamicModule = RedisModule.forRoot(options);
    const useFactory = () => options;
    const asyncModule = RedisModule.forRootAsync({
      useFactory,
    });
    const syncHost = dynamicModule.imports?.[0] as DynamicModule;
    const asyncHost = asyncModule.imports?.[0] as DynamicModule;

    expect(defaultModule.module).toBe(RedisModule);
    expect(dynamicModule.module).toBe(RedisModule);
    expect(syncHost.providers).toEqual(
      expect.arrayContaining([
        {
          provide: MODULE_OPTIONS_TOKEN,
          useValue: options,
        },
      ]),
    );
    expect(asyncHost.providers).toEqual(
      expect.arrayContaining([
        {
          inject: [],
          provide: MODULE_OPTIONS_TOKEN,
          useFactory,
        },
      ]),
    );
  });

  it("should create Redis clients from env config merged with options", () => {
    const providers = Reflect.getMetadata(
      MODULE_METADATA.PROVIDERS,
      RedisCoreModule,
    ) as RedisProvider[];
    const redisProvider = providers.find(
      (provider) => provider.provide === mockRedis,
    );

    expect(redisProvider).toBeDefined();
    expect(
      redisProvider?.useFactory({
        db: 1,
        healthCheck: false,
      }),
    ).toBe(mockRedisInstance);
    expect(loadConfigFromEnv).toHaveBeenCalledTimes(1);
    expect(mockRedis).toHaveBeenCalledWith({
      db: 1,
      host: "redis.local",
    });
  });

  it("should close Redis on application shutdown", async () => {
    const module = new RedisCoreModule(mockRedisInstance as never);

    await module.onApplicationShutdown();

    expect(mockRedisInstance.quit).toHaveBeenCalledTimes(1);
  });
});
