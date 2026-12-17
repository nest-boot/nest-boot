import type { MiddlewareManager } from "@nest-boot/middleware";
import { RequestContextMiddleware } from "@nest-boot/request-context";
import { GLOBAL_MODULE_METADATA } from "@nestjs/common/constants";
import i18next from "i18next";

import type { I18nMiddleware } from "./i18n.middleware.js";
import { I18nModule } from "./i18n.module.js";
import { I18nCoreModule } from "./i18n-core.module.js";
import { getDefaultI18nInstance } from "./utils/get-default-i18n-instance.util.js";
import { setDefaultI18nInstance } from "./utils/set-default-i18n-instance.util.js";

describe("I18nModule", () => {
  it("is non-global and registers language detection after request context", () => {
    expect(
      Reflect.getMetadata(GLOBAL_MODULE_METADATA, I18nModule),
    ).toBeUndefined();
    const use = vi.fn();
    const middleware = {} as I18nMiddleware;
    const core = new I18nCoreModule(
      { use } as unknown as MiddlewareManager,
      middleware,
      i18next.createInstance(),
    );

    expect(use).toHaveBeenCalledWith(middleware, {
      dependencies: [RequestContextMiddleware],
    });
    core.onApplicationShutdown();
  });

  it("clears only the fallback instance owned by the closing application", () => {
    const manager = { use: vi.fn() } as unknown as MiddlewareManager;
    const middleware = {} as I18nMiddleware;
    const instance = i18next.createInstance();
    const first = new I18nCoreModule(
      manager,
      middleware,
      i18next.createInstance(),
    );
    const second = new I18nCoreModule(manager, middleware, instance);
    setDefaultI18nInstance(instance);

    first.onApplicationShutdown();
    expect(getDefaultI18nInstance()).toBe(instance);
    second.onApplicationShutdown();
    expect(getDefaultI18nInstance()).toBeUndefined();
  });
});
