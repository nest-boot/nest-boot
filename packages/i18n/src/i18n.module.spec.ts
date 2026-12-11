import type { MiddlewareManager } from "@nest-boot/middleware";
import { RequestContextMiddleware } from "@nest-boot/request-context";
import type { FactoryProvider } from "@nestjs/common";
import {
  GLOBAL_MODULE_METADATA,
  MODULE_METADATA,
} from "@nestjs/common/constants";

import { I18N, MODULE_OPTIONS_TOKEN } from "./i18n.constants.js";
import type { I18nMiddleware } from "./i18n.middleware.js";
import { I18nModule } from "./i18n.module.js";
import { I18nCoreModule } from "./i18n-core.module.js";
import type { I18nModuleOptions } from "./types/i18n-module-options.type.js";
import { getDefaultI18nInstance } from "./utils/get-default-i18n-instance.util.js";

const mocks = vi.hoisted(() => ({
  createInstance: vi.fn(),
  init: vi.fn(() => Promise.resolve()),
  use: vi.fn(),
}));

vi.mock("i18next", () => {
  const createMockInstance = () => {
    const instance = {
      init: mocks.init,
      use: mocks.use,
    };
    mocks.use.mockReturnValue(instance);
    return instance;
  };
  mocks.createInstance.mockImplementation(createMockInstance);

  return {
    default: {
      createInstance: mocks.createInstance,
    },
  };
});

vi.mock("i18next-fs-backend", () => ({
  default: class TestBackend {},
}));

vi.mock("i18next-http-middleware", () => ({
  handle: vi.fn(),
  LanguageDetector: class TestLanguageDetector {},
}));

describe("I18nModule", () => {
  beforeEach(() => {
    mocks.createInstance.mockClear();
    mocks.init.mockClear();
    mocks.use.mockClear();
  });

  it("is non-global and initializes a fresh i18next instance with resolved defaults", async () => {
    const options: I18nModuleOptions = {
      lng: "de",
      resources: {
        de: { translation: { greeting: "Hallo" } },
      },
    };
    const optionsProvider = getProvider(MODULE_OPTIONS_TOKEN);
    const provider = getProvider(I18N);

    expect(
      Reflect.getMetadata(GLOBAL_MODULE_METADATA, I18nModule),
    ).toBeUndefined();
    const resolvedDefaults = optionsProvider.useFactory();
    const firstInstance = (await provider.useFactory(
      resolvedDefaults,
    )) as unknown;
    expect(mocks.createInstance).toHaveBeenCalledOnce();
    expect(getDefaultI18nInstance()).toBe(firstInstance);
    expect(mocks.init).toHaveBeenCalledWith({
      backend: {
        addPath: expect.stringContaining("locales/{{lng}}/{{ns}}.json"),
        loadPath: expect.stringContaining("locales/{{lng}}/{{ns}}.json"),
      },
      fallbackLng: "en",
      interpolation: { escapeValue: false },
      keySeparator: false,
    });

    mocks.init.mockClear();
    const resolvedCustom = optionsProvider.useFactory(options);
    const secondInstance = (await provider.useFactory(
      resolvedCustom,
    )) as unknown;
    expect(secondInstance).not.toBe(firstInstance);
    expect(getDefaultI18nInstance()).toBe(secondInstance);
    expect(mocks.init).toHaveBeenCalledWith({
      backend: {
        addPath: expect.stringContaining("locales/{{lng}}/{{ns}}.json"),
        loadPath: expect.stringContaining("locales/{{lng}}/{{ns}}.json"),
      },
      fallbackLng: "en",
      interpolation: { escapeValue: false },
      keySeparator: false,
      lng: "de",
      resources: options.resources,
    });
  });

  it("registers i18n middleware after request context middleware and clears only the owned fallback instance on shutdown", async () => {
    const forRoutes = vi.fn();
    const dependencies = vi.fn(() => ({ forRoutes }));
    const apply = vi.fn(() => ({ dependencies }));
    const middlewareManager = { apply } as unknown as MiddlewareManager;
    const i18nMiddleware = {} as I18nMiddleware;

    const bareModule = new I18nCoreModule(
      middlewareManager,
      i18nMiddleware,
      {} as never,
    );
    bareModule.onApplicationShutdown();

    expect(apply).toHaveBeenCalledWith(i18nMiddleware);
    expect(dependencies).toHaveBeenCalledWith(RequestContextMiddleware);
    expect(forRoutes).toHaveBeenCalledWith("/{*path}");

    const optionsProvider = getProvider(MODULE_OPTIONS_TOKEN);
    const provider = getProvider(I18N);
    const resolvedDefaults = optionsProvider.useFactory();
    const firstInstance = await provider.useFactory(resolvedDefaults);
    const secondInstance = await provider.useFactory(resolvedDefaults);

    const firstModule = new I18nCoreModule(
      middlewareManager,
      i18nMiddleware,
      firstInstance as never,
    );
    firstModule.onApplicationShutdown();
    expect(getDefaultI18nInstance()).toBe(secondInstance);

    const secondModule = new I18nCoreModule(
      middlewareManager,
      i18nMiddleware,
      secondInstance as never,
    );
    secondModule.onApplicationShutdown();
    expect(getDefaultI18nInstance()).toBeUndefined();
  });
});

/**
 * Returns factory provider registered under `token` on I18nCoreModule.
 * @param token - Provider injection token.
 * @returns Matching factory provider on I18nCoreModule.
 */
function getProvider(token: symbol): FactoryProvider<I18nModuleOptions> {
  const providers = Reflect.getMetadata(
    MODULE_METADATA.PROVIDERS,
    I18nCoreModule,
  ) as unknown[] | undefined;
  const provider = providers?.find(
    (candidate): candidate is FactoryProvider<I18nModuleOptions> =>
      typeof candidate === "object" &&
      candidate !== null &&
      "provide" in candidate &&
      candidate.provide === token,
  );

  if (!provider) {
    throw new Error(`Expected provider for ${String(token)}`);
  }

  return provider;
}
