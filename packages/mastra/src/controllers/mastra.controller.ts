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
  Get,
  Header,
  Inject,
  type MessageEvent,
  NotFoundException,
  Optional,
  Param,
  PayloadTooLargeException,
  Req,
  Res,
  Sse,
  type StreamableFile,
  UseFilters,
  UseInterceptors,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApplicationConfig } from "@nestjs/core";
import type { Request, Response } from "express";
import type { Observable } from "rxjs";

import { MastraStudioService } from "../services/mastra-studio.service.js";
import { getMastraRoutePath } from "../utils/get-mastra-route-path.util.js";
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
@Controller({ version: VERSION_NEUTRAL })
export class MastraController {
  constructor(
    @Inject(MASTRA_OPTIONS)
    private readonly options: MastraCoreModuleOptions,
    private readonly routeHandlerService: RouteHandlerService,
    private readonly requestContextService: RequestContextService,
    private readonly mastraThrottleGuard: MastraThrottleGuard,
    private readonly mastraStudioService: MastraStudioService,
    @Optional() private readonly applicationConfig?: ApplicationConfig,
  ) {}

  /**
   * Identifies the running Studio instance and keeps the browser connected.
   * @returns Events until the client disconnects.
   */
  @Sse("studio/refresh-events")
  @Header("X-Accel-Buffering", "no")
  studioEvents(): Observable<MessageEvent> {
    return this.mastraStudioService.refresh();
  }

  /**
   * Serves the bundled UI and its client-side routes.
   * @param segments - Path segments relative to Studio.
   * @param response - Express response.
   * @returns The HTML shell or a static asset.
   */
  @Get(["studio", "studio/{*path}"])
  studio(
    @Param("path") segments: string[] | undefined,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile | string> {
    return this.mastraStudioService.serve(segments, response);
  }

  /**
   * Dispatches incoming requests to matched Mastra API routes.
   * @param req - Incoming Express request
   * @param _res - Outgoing Express response managed by StreamingInterceptor
   * @returns Mastra route handler result for StreamingInterceptor
   */
  @UseInterceptors(
    RequestTrackingInterceptor,
    TracingInterceptor,
    StreamingInterceptor,
  )
  @UseFilters(MastraExceptionFilter)
  @All(["", "{*path}"])
  async handleRequest(
    @Req() req: RequestWithMastraMetadata,
    @Res({ passthrough: true }) _res: Response,
  ): Promise<unknown> {
    const requestPath = req.path;
    const method = req.method.toUpperCase();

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
