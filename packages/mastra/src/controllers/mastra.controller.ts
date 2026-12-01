import {
  MASTRA_OPTIONS,
  MastraExceptionFilter,
  type MastraModuleOptions as MastraCoreModuleOptions,
  MastraThrottleGuard,
  parseMultipartFormData,
  RequestContextService,
  RequestTrackingInterceptor,
  RouteHandlerService,
  StreamingInterceptor,
  TracingInterceptor,
} from "@mastra/nestjs";
import {
  All,
  Controller,
  Inject,
  NotFoundException,
  Optional,
  PayloadTooLargeException,
  Req,
  Res,
  UseFilters,
  UseInterceptors,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApplicationConfig } from "@nestjs/core";
import type { Request, Response } from "express";

import { DEFAULT_MASTRA_SERVER_PREFIX } from "../mastra.constants.js";
import { MASTRA_MODULE_OPTIONS } from "../mastra.module-definition.js";
import type { MastraModuleOptions } from "../types/mastra-module-options.type.js";
import { getMastraRoutePath } from "../utils/get-mastra-route-path.util.js";
import { normalizeMastraServerOptions } from "../utils/normalize-mastra-server-options.util.js";
import { parseQueryParams } from "../utils/parse-query-params.util.js";
import { toWebRequest } from "../utils/to-web-request.util.js";

const BODY_HTTP_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

interface RequestWithMastraMetadata extends Request {
  mastraRawBodySize?: number;
}

/**
 * NestJS controller exposing Mastra HTTP API routes under the configured prefix
 * (default `/api/mastra`), reusing `@mastra/nestjs` services and interceptors while
 * keeping full control over NestJS routing, guards, and authorization.
 */
@Controller({ path: DEFAULT_MASTRA_SERVER_PREFIX, version: VERSION_NEUTRAL })
@UseInterceptors(
  RequestTrackingInterceptor,
  TracingInterceptor,
  StreamingInterceptor,
)
@UseFilters(MastraExceptionFilter)
export class MastraController {
  private readonly serverEnabled: boolean;

  constructor(
    @Inject(MASTRA_MODULE_OPTIONS)
    moduleOptions: MastraModuleOptions,
    @Inject(MASTRA_OPTIONS)
    private readonly options: MastraCoreModuleOptions,
    private readonly routeHandlerService: RouteHandlerService,
    private readonly requestContextService: RequestContextService,
    private readonly mastraThrottleGuard: MastraThrottleGuard,
    @Optional() private readonly applicationConfig?: ApplicationConfig,
  ) {
    this.serverEnabled = normalizeMastraServerOptions(
      moduleOptions.server,
    ).enabled;
  }

  /**
   * Dispatches incoming requests to matched Mastra API routes.
   * @param req - Incoming Express request
   * @param _res - Outgoing Express response managed by StreamingInterceptor
   * @returns Mastra route handler result for StreamingInterceptor
   */
  @All(["", "{*path}"])
  async handleRequest(
    @Req() req: RequestWithMastraMetadata,
    @Res({ passthrough: true }) _res: Response,
  ): Promise<unknown> {
    const requestPath = req.path;
    const method = req.method.toUpperCase();

    if (!this.serverEnabled) {
      throw new NotFoundException(`Route not found: ${method} ${requestPath}`);
    }
    const routePath = getMastraRoutePath(
      requestPath,
      this.options.prefix,
      this.applicationConfig?.getGlobalPrefix(),
    );
    const matchResult =
      routePath && !routePath.includes("//")
        ? this.routeHandlerService.matchRoute(method, routePath)
        : null;

    if (!matchResult) {
      throw new NotFoundException(`Route not found: ${method} ${requestPath}`);
    }

    const { route, pathParams } = matchResult;

    if (this.options.rateLimitOptions?.enabled !== false && routePath) {
      const { limit, windowMs } = this.mastraThrottleGuard.getRateLimitSettings(
        req,
        undefined,
        routePath,
      );
      await this.mastraThrottleGuard.checkLimit(
        req,
        limit,
        windowMs,
        routePath,
      );
    }

    const queryParams = parseQueryParams(req.query, pathParams);
    const body = await this.parseBody(req, route.maxBodySize);

    return await this.routeHandlerService.executeHandler(route, {
      pathParams,
      queryParams,
      body,
      requestContext: this.requestContextService.requestContext,
      abortSignal: this.requestContextService.abortSignal,
      request: toWebRequest(req),
    });
  }

  private async parseBody(
    req: RequestWithMastraMetadata,
    routeMaxBodySize?: number,
  ): Promise<unknown> {
    if (!BODY_HTTP_METHODS.has(req.method.toUpperCase())) {
      return undefined;
    }

    const contentType = req.headers["content-type"] ?? "";
    if (contentType.includes("multipart/form-data")) {
      return await parseMultipartFormData(req, {
        maxFileSize:
          routeMaxBodySize ?? this.options.bodyLimitOptions?.maxFileSize,
        allowedMimeTypes: this.options.bodyLimitOptions?.allowedMimeTypes,
      });
    }

    if (routeMaxBodySize !== undefined) {
      const rawBodySize = req.mastraRawBodySize;
      const contentLength = Number.parseInt(
        req.headers["content-length"] ?? "",
        10,
      );
      const bodySize =
        rawBodySize ??
        (Number.isNaN(contentLength)
          ? req.body === undefined
            ? 0
            : Buffer.byteLength(JSON.stringify(req.body), "utf8")
          : contentLength);

      if (bodySize > routeMaxBodySize) {
        throw new PayloadTooLargeException("Request body too large");
      }
    }

    return req.body === undefined ? {} : req.body;
  }
}
