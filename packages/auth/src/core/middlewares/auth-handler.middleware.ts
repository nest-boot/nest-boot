import type { IncomingMessage, ServerResponse } from "node:http";

import { DEFAULT_JWKS_PATH, JWKS_PATH } from "@nest-boot/jwt";
import {
  Inject,
  Injectable,
  type NestMiddleware,
  Optional,
} from "@nestjs/common";
import type { Auth } from "better-auth";
import { toNodeHandler } from "better-auth/node";

import { MODULE_OPTIONS_TOKEN } from "../../auth.constants.js";
import { consentWorkspace } from "../../oauth-provider/constants/oauth-provider.constants.js";
import { createResourceHandler } from "../../oauth-provider/utils/create-resource-handler.util.js";
import { hasOAuthProvider } from "../../oauth-provider/utils/has-oauth-provider.util.js";
import { AUTH_TOKEN } from "../constants/auth.constants.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";

/**
 * Mounts the internal Better Auth HTTP handler.
 * @internal
 */
@Injectable()
export class AuthHandlerMiddleware implements NestMiddleware<
  IncomingMessage,
  ServerResponse
> {
  private readonly handler: ReturnType<typeof toNodeHandler>;

  /**
   * Creates the HTTP handler from the dependency-injected auth instance.
   * @param auth - Configured Better Auth instance.
   * @param options - Optional workspace OAuth configuration.
   * @param jwksPath - Public key path registered by JwtModule.
   */
  constructor(
    @Inject(AUTH_TOKEN) auth: unknown,
    @Optional() @Inject(MODULE_OPTIONS_TOKEN) options?: AuthModuleOptions,
    @Optional() @Inject(JWKS_PATH) jwksPath = DEFAULT_JWKS_PATH,
  ) {
    const instance = auth as Auth;
    this.handler = toNodeHandler(
      options && hasOAuthProvider(options)
        ? createResourceHandler(instance, options.oauthProvider, jwksPath)
        : instance,
    );
  }

  /**
   * Delegates an incoming auth endpoint request to Better Auth.
   * @param req - Incoming HTTP request.
   * @param res - Outgoing HTTP response.
   * @returns Promise that resolves when the auth handler has completed.
   */
  use(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (
      req.method === "POST" &&
      req.url?.split("?")[0]?.endsWith("/oauth2/consent")
    ) {
      const workspace = req.headers["x-workspace"];
      if (typeof workspace === "string") {
        return consentWorkspace.run(workspace, () => this.handler(req, res));
      }
    }
    return this.handler(req, res);
  }
}
