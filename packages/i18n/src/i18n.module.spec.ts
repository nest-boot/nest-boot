import type { MiddlewareManager } from "@nest-boot/middleware";
import { RequestContextMiddleware } from "@nest-boot/request-context";
import { GLOBAL_MODULE_METADATA } from "@nestjs/common/constants";

import type { I18nMiddleware } from "./i18n.middleware.js";
import { I18nModule } from "./i18n.module.js";
import { I18nCoreModule } from "./i18n-core.module.js";

describe("I18nModule", () => {
  it("is non-global and registers language detection after request context", () => {
    expect(
      Reflect.getMetadata(GLOBAL_MODULE_METADATA, I18nModule),
    ).toBeUndefined();
    const use = vi.fn();
    const middleware = {} as I18nMiddleware;
    new I18nCoreModule({ use } as unknown as MiddlewareManager, middleware);

    expect(use).toHaveBeenCalledWith(middleware, {
      dependencies: [RequestContextMiddleware],
    });
  });
});
