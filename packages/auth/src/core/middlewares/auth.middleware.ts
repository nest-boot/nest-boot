import { cookies } from "@nest-boot/request-context";
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  type NestMiddleware,
  type OnModuleInit,
  Optional,
  UnauthorizedException,
} from "@nestjs/common";
import { ApplicationConfig } from "@nestjs/core";
import type { NextFunction, Request, Response } from "express";

import { ApiKeyAuthenticationService } from "../../api-key/services/api-key-authentication.service.js";
import { extractApiKey } from "../../api-key/utils/extract-api-key.util.js";
import { MODULE_OPTIONS_TOKEN } from "../../auth.constants.js";
import { intersectPermissions } from "../../common/utils/intersect-permissions.util.js";
import { OAUTH_TOKEN_PREFIX } from "../../oauth-provider/constants/oauth-provider.constants.js";
import { OAuthAuthenticationService } from "../../oauth-provider/services/oauth-authentication.service.js";
import type { ResolvedOAuthProviderOptions } from "../../oauth-provider/types/resolved-oauth-provider-options.type.js";
import { hasOAuthProvider } from "../../oauth-provider/utils/has-oauth-provider.util.js";
import { oauthResourcePermissions } from "../../oauth-provider/utils/oauth-resource-permissions.util.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import type { AuthContextPatch } from "../interfaces/auth-context-patch.interface.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";
import { AuthContextService } from "../services/auth-context.service.js";
import { SessionService } from "../services/session.service.js";
import { resolveOAuthResourcePath } from "../utils/resolve-oauth-resource-path.util.js";

/** Resolves and publishes the authentication context for an incoming HTTP request. */
@Injectable()
export class AuthMiddleware implements NestMiddleware, OnModuleInit {
  private oauthResources?: ReturnType<AuthMiddleware["resolveResources"]>;

  /**
   * Creates the authentication-context middleware.
   * @param options - Authentication module configuration.
   * @param sessionService - Service for session queries and revocation.
   * @param apiKeyAuthenticationService - Service for validating or managing API keys.
   * @param authContextService - Internal authentication context coordinator.
   * @param oAuthAuthenticationService - OAuth access token verifier.
   * @param applicationConfig - Nest routing configuration for the API root.
   */
  constructor(
    @Optional()
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options: AuthModuleOptions = {},
    private readonly sessionService: SessionService,
    private readonly apiKeyAuthenticationService: ApiKeyAuthenticationService,
    private readonly authContextService: AuthContextService,
    @Optional()
    private readonly oAuthAuthenticationService?: OAuthAuthenticationService,
    private readonly applicationConfig?: ApplicationConfig,
  ) {}

  /** Bind public resource paths after the application configures its global prefix. */
  onModuleInit(): void {
    this.oauthResources = this.resolveResources();
  }

  private resolveResources() {
    if (!hasOAuthProvider(this.options)) {
      return;
    }
    const provider: ResolvedOAuthProviderOptions = this.options.oauthProvider;
    return provider.resources
      .map((resource) => {
        const url = new URL(resource.identifier);
        const permissions = oauthResourcePermissions(
          provider.allowedPermissions,
          resource,
        );
        const defaults = intersectPermissions(
          provider.defaultPermissions ?? [],
          permissions,
        );
        return {
          resource,
          path: url.pathname.toLowerCase(),
          origin: url.origin,
          consentOrigin: new URL(provider.consentPage).origin,
          challengeScopes: defaults.length ? defaults : permissions,
        };
      })
      .sort((a, b) => b.path.length - a.path.length);
  }

  /**
   * Resolves workspace, credentials, and membership in their required order.
   * @param req - Incoming HTTP request.
   * @param res - Outgoing HTTP response.
   * @param next - Next handler in the Nest execution chain.
   */
  async use(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const path =
        this.oauthResources &&
        (req.originalUrl.split("?")[0].replace(/\/$/, "") || "/").toLowerCase();
      // Prefer the most specific path so a site token cannot be used at an MCP endpoint.
      const match = this.oauthResources?.find(
        (entry) =>
          entry.path === "/" ||
          entry.path === path ||
          path?.startsWith(entry.path + "/"),
      );
      const isChallengeEndpoint =
        !!match &&
        path ===
          (match.path === "/"
            ? resolveOAuthResourcePath(
                "/",
                this.applicationConfig,
              ).toLowerCase()
            : match.path);
      const origin = req.headers.origin;
      if (
        isChallengeEndpoint &&
        origin &&
        origin !== match.origin &&
        origin !== match.consentOrigin
      ) {
        throw new ForbiddenException("Untrusted resource origin");
      }
      const bearer = extractApiKey(req);
      // Reject misplaced refresh tokens and old JWTs before considering cookies.
      const hasOAuthToken =
        bearer?.startsWith(OAUTH_TOKEN_PREFIX.opaqueAccessToken) === true ||
        bearer?.startsWith(OAUTH_TOKEN_PREFIX.refreshToken) === true ||
        bearer?.includes(".") === true ||
        /^DPoP\s/i.test(req.headers.authorization ?? "");
      if (
        this.oauthResources &&
        (hasOAuthToken || (isChallengeEndpoint && !bearer))
      ) {
        if (!match || !this.oAuthAuthenticationService) {
          throw new UnauthorizedException();
        }
        const identity = await this.oAuthAuthenticationService.authenticate(
          req,
          res,
          match.resource,
          match.challengeScopes,
          isChallengeEndpoint,
        );
        if (!identity) {
          return;
        }
        this.authContextService.initialize(identity);
      } else {
        this.authContextService.initialize(
          await this.resolveIdentity(req, bearer, isChallengeEndpoint),
        );
      }
      next();
    } catch (error) {
      try {
        this.authContextService.clear();
      } catch {
        /* Preserve the original authentication failure. */
      }
      next(error);
    }
  }

  private async resolveIdentity(
    req: Request,
    plaintext: string | null,
    isChallengeEndpoint: boolean,
  ): Promise<AuthContextPatch> {
    const workspace = await this.findSelectedWorkspace(
      req,
      isChallengeEndpoint,
    );
    const session = isChallengeEndpoint
      ? null
      : await this.sessionService.getCurrentAuthenticatedSession();
    if (session) {
      return {
        apiKey: null,
        user: session.user,
        session: session.session,
        selectedWorkspace: workspace,
        member: await this.authContextService.findWorkspaceMember(
          session.user,
          workspace,
        ),
      };
    }
    if (!plaintext) {
      return {
        apiKey: null,
        user: null,
        session: null,
        member: null,
        selectedWorkspace: workspace,
      };
    }
    if (!this.apiKeyAuthenticationService) {
      throw new UnauthorizedException("API keys are disabled");
    }
    const validation =
      await this.apiKeyAuthenticationService.validate(plaintext);
    if ("systemAccount" in validation) {
      return {
        apiKey: validation.apiKey,
        user: null,
        session: null,
        member: null,
        selectedWorkspace: workspace,
      };
    }
    return {
      apiKey: validation.apiKey,
      user: validation.user,
      session: null,
      selectedWorkspace: workspace,
      member: !("member" in validation)
        ? await this.authContextService.findWorkspaceMember(
            validation.user,
            workspace,
          )
        : workspace?.id === validation.workspace.id
          ? validation.member
          : null,
    };
  }

  private async findSelectedWorkspace(
    req: Request,
    isChallengeEndpoint: boolean,
  ): Promise<Workspace | null> {
    if (this.options.features?.workspace?.enabled !== true) {
      return null;
    }
    const header = req.headers["x-workspace"];
    if (Array.isArray(header) && header.length !== 1) {
      throw new BadRequestException("Invalid workspace selector");
    }
    const selector = (
      (Array.isArray(header) ? header[0] : header) ??
      (isChallengeEndpoint ? undefined : cookies().get("workspace")?.value)
    )?.trim();
    if (!selector) {
      return null;
    }
    return await this.authContextService.findSelectedWorkspace(selector);
  }
}
