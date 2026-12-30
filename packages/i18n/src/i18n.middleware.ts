import { RequestContext } from "@nest-boot/request-context";
import { Inject, Injectable, type NestMiddleware } from "@nestjs/common";
import type { Handler, Request, Response } from "express";
import type { i18n } from "i18next";
import * as middleware from "i18next-http-middleware";

import { I18N } from "./i18n.constants.js";

/**
 * Internal middleware that detects the request language and stores the i18n instance in the request context.
 *
 * Uses `i18next-http-middleware` for language detection from headers,
 * cookies, or query parameters, then makes the i18n instance available
 * via {@link RequestContext}.
 */
@Injectable()
export class I18nMiddleware implements NestMiddleware {
  /**
   * i18next-http-middleware handler.
   * @internal
   */
  private readonly handler: Handler;

  /**
   * Creates a language detector for the module's i18next instance.
   * @param instance - Configured i18next instance.
   */
  constructor(@Inject(I18N) instance: i18n) {
    this.handler = middleware.handle(instance);
  }

  /**
   * Handles language detection and stores the i18n instance in the request context.
   * @param req - Express request object
   * @param res - Express response object
   * @param next - Express next function
   */
  use(req: Request, res: Response, next: () => void): void {
    void this.handler(req, res, () => {
      RequestContext.set(I18N, req.i18n);
      RequestContext.setLanguage(
        req.i18n.resolvedLanguage ?? req.i18n.language,
      );
      next();
    });
  }
}
