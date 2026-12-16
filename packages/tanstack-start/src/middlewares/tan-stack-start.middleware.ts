import { resolve } from "node:path";

import {
  Inject,
  Injectable,
  type NestMiddleware,
  Optional,
} from "@nestjs/common";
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
import { sendResponse } from "../utils/send-response.util.js";

/** Express bridge for assets, SSR, server routes and server functions. */
@Injectable()
export class TanStackStartMiddleware implements NestMiddleware {
  private readonly limit: number;
  private assets?: RequestHandler;
  private entry?: TanStackStartServerEntry;

  /**
   * Validates configuration without loading web assets in CLI processes.
   * @param options - Present only for root registration.
   * @throws {TypeError} For an invalid request limit.
   */
  constructor(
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
  }

  /** @returns Whether the root application registered web hosting. */
  get enabled(): boolean {
    return this.options !== undefined;
  }

  /**
   * Binds the handler once for this Nest instance.
   * @param entry - Start Fetch handler.
   * @param clientDirectory - Built client directory when serving production assets.
   * @throws {TypeError} If the server entry has no fetch method.
   */
  attach(entry: TanStackStartServerEntry, clientDirectory?: string): void {
    if (typeof entry?.fetch !== "function") {
      throw new TypeError(
        "TanStack Start server entry must export a default object with fetch().",
      );
    }
    this.entry = entry;
    const directory = this.options?.clientDirectory ?? clientDirectory;
    if (directory) {
      this.assets = express.static(resolve(directory), {
        index: false,
        redirect: false,
      });
    }
  }

  /**
   * Tries static files before Start for requests that fell through Nest routing.
   * @param req - Original request.
   * @param res - Express response.
   * @param next - Forward errors to the Nest exception handler.
   */
  use(req: Request, res: Response, next: NextFunction): void {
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
    // Express owns the proxy trust policy. Keep srvx's parsed path and query.
    const url = request._url;
    const protocol = req.secure ? "https:" : "http:";
    const host = req.host;
    if (url && (protocol !== url.protocol || host !== req.headers.host)) {
      url.protocol = protocol;
      if (host) {
        // Assigning a host without a port would retain the internal listener port.
        url.port = "";
        url.host = host;
      }
    }
    const context = (await this.options?.createContext?.(request)) ?? {};
    const response = await this.entry.fetch(request, { context });
    await sendResponse(response, res, request.signal);
  }
}
