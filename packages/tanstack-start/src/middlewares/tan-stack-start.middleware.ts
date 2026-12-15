import { resolve } from "node:path";

import {
  Inject,
  Injectable,
  type NestMiddleware,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
  Optional,
} from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";
import express, {
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from "express";
import { BodyTooLargeError, createBodyTooLargeError } from "srvx/body-limit";
import { NodeRequest } from "srvx/node";

import type { TanStackStartModuleOptions } from "../interfaces/tan-stack-start-module-options.interface.js";
import type { TanStackStartServerEntry } from "../interfaces/tan-stack-start-server-entry.interface.js";
import { MODULE_OPTIONS_TOKEN } from "../tan-stack-start.module-definition.js";
import { loadServerEntry } from "../utils/load-server-entry.util.js";
import { sendResponse } from "../utils/send-response.util.js";

/** Express bridge for assets, SSR, server routes and server functions. */
@Injectable()
export class TanStackStartMiddleware
  implements NestMiddleware, OnApplicationBootstrap, OnModuleDestroy
{
  private readonly prefixes: string[];
  private readonly limit: number;
  private assets?: RequestHandler;
  private entry?: TanStackStartServerEntry;
  private closeVite?: () => Promise<void>;

  /**
   * Validates configuration without loading web assets in CLI processes.
   * @param httpAdapterHost - Nest HTTP adapter.
   * @param options - Present only for root registration.
   * @throws {TypeError} For invalid route prefixes or request limits.
   */
  constructor(
    @Inject(HttpAdapterHost) private readonly httpAdapterHost: HttpAdapterHost,
    @Optional()
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options?: TanStackStartModuleOptions,
  ) {
    this.limit = options?.maxRequestBodySize ?? 1024 * 1024;
    if (!Number.isSafeInteger(this.limit) || this.limit <= 0) {
      throw new TypeError(
        "maxRequestBodySize must be a positive safe integer.",
      );
    }
    this.prefixes = (options?.exclude ?? ["/api", "/.well-known"]).map(
      (prefix) => {
        if (!prefix.startsWith("/") || prefix === "/" || /[?#*]/.test(prefix)) {
          throw new TypeError(
            "Use literal path prefixes such as /api in exclude.",
          );
        }
        return prefix.replace(/\/+$/, "").toLowerCase();
      },
    );
  }

  /** @returns Whether the root application registered web hosting. */
  get enabled(): boolean {
    return this.options !== undefined;
  }

  /**
   * Loads the HTTP runtime only when Nest has an HTTP adapter.
   * @throws {Error} For incompatible adapters or a missing Vite SSR runner.
   */
  async onApplicationBootstrap(): Promise<void> {
    const adapter = this.httpAdapterHost.httpAdapter;
    if (!adapter || !this.options) {
      return;
    }
    if (adapter.getType() !== "express") {
      throw new Error("TanStackStartModule requires the Nest Express adapter.");
    }
    if (this.options.dev) {
      const { createServer, isRunnableDevEnvironment } = await import("vite");
      const vite = await createServer({
        appType: "custom",
        server: {
          middlewareMode: true,
          ws: { server: adapter.getHttpServer() },
        },
      });
      const env = vite.environments.ssr;
      if (!isRunnableDevEnvironment(env)) {
        await vite.close();
        throw new Error(
          "TanStack Start requires a runnable Vite SSR environment.",
        );
      }
      this.closeVite = () => vite.close();
      this.assets = vite.middlewares;
      this.entry = {
        async fetch(request, options) {
          const { default: entry } = await env.runner.import<{
            default: TanStackStartServerEntry;
          }>("virtual:tanstack-start-server-entry");
          return await entry.fetch(request, options);
        },
      };
      return;
    }
    this.entry = await loadServerEntry(this.options.serverEntry);
    if (this.options.clientDirectory !== false) {
      this.assets = express.static(
        resolve(this.options.clientDirectory ?? "dist/client"),
        {
          index: false,
          redirect: false,
        },
      );
    }
  }

  /** Closes the dev file watcher and HMR transport. */
  async onModuleDestroy(): Promise<void> {
    await this.closeVite?.();
  }

  /**
   * Leaves reserved namespaces with Nest and tries static files before Start.
   * @param req - Original request.
   * @param res - Express response.
   * @param next - Continue Nest routing or report a failure.
   */
  use(req: Request, res: Response, next: NextFunction): void {
    const path = req.path.toLowerCase();
    if (
      this.prefixes.some(
        (prefix) => path === prefix || path.startsWith(prefix + "/"),
      )
    ) {
      next();
      return;
    }
    const render = (error?: unknown) => {
      if (error) {
        next(error);
        return;
      }
      req.url = req.originalUrl;
      void this.render(req, res).catch((err: unknown) => {
        if (res.destroyed) {
          return;
        }
        if (res.headersSent) {
          res.destroy(err instanceof Error ? err : undefined);
        } else if (err instanceof BodyTooLargeError) {
          // A streamed request may still have unread bytes after the limit.
          res.setHeader("Connection", "close");
          res.sendStatus(413);
        } else {
          next(err);
        }
      });
    };
    if (this.assets) {
      void this.assets(req, res, render);
    } else {
      render();
    }
  }

  /**
   * Dispatches with a new context for every dynamic request.
   * @param req - Express request.
   * @param res - Express response.
   * @throws {Error} If the HTTP runtime was not initialized.
   * @throws {BodyTooLargeError} If the request body exceeds the configured size.
   */
  private async render(req: Request, res: Response): Promise<void> {
    if (!this.entry) {
      throw new Error("TanStack Start has not been initialized.");
    }
    if (Number(req.headers["content-length"]) > this.limit) {
      throw createBodyTooLargeError(this.limit);
    }
    const request = new NodeRequest({
      req,
      res,
      maxRequestBodySize: this.limit,
    });
    const context = (await this.options?.createContext?.(request)) ?? {};
    await sendResponse(await this.entry.fetch(request, { context }), res);
  }
}
