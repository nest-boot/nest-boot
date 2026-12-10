import { EntityManager } from "@mikro-orm/core";
import { cookies } from "@nest-boot/request-context";
import {
  BadRequestException,
  Inject,
  Injectable,
  type NestMiddleware,
  Optional,
  UnauthorizedException,
} from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";
import { z } from "zod";

import { ApiKeyAuthenticationService } from "../../api-key/services/api-key-authentication.service.js";
import { extractApiKey } from "../../api-key/utils/extract-api-key.util.js";
import { MODULE_OPTIONS_TOKEN } from "../../auth.constants.js";
import { urlIdentifierSchema } from "../../common/constants/url-identifier.constants.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import type { AuthContextPatch } from "../interfaces/auth-context-patch.interface.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";
import { AuthContextService } from "../services/auth-context.service.js";
import { SessionService } from "../services/session.service.js";
import { resolveAuthFeatures } from "../utils/resolve-auth-features.util.js";

/** Resolves and publishes the authentication context for an incoming HTTP request. */
@Injectable()
export class AuthMiddleware implements NestMiddleware {
  /**
   * Creates the authentication-context middleware.
   * @param options - Authentication module configuration.
   * @param sessionService - Service for session queries and revocation.
   * @param apiKeyAuthenticationService - Service for validating or managing API keys.
   * @param em - Entity manager used for persistence.
   * @param authContextService - Internal authentication context coordinator.
   */
  constructor(
    @Optional()
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options: AuthModuleOptions = {},
    private readonly sessionService: SessionService,
    @Optional()
    @Inject(ApiKeyAuthenticationService)
    private readonly apiKeyAuthenticationService:
      | ApiKeyAuthenticationService
      | undefined,
    private readonly em: EntityManager,
    private readonly authContextService: AuthContextService,
  ) {}

  /**
   * Resolves workspace, credentials, and membership in their required order.
   * @param req - Incoming HTTP request.
   * @param _res - Outgoing HTTP response.
   * @param next - Next handler in the Nest execution chain.
   */
  async use(req: Request, _res: Response, next: NextFunction): Promise<void> {
    try {
      this.authContextService.initialize(await this.resolveIdentity(req));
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

  private async resolveIdentity(req: Request): Promise<AuthContextPatch> {
    const workspace = await this.findSelectedWorkspace(req);
    const session = await this.sessionService.getCurrentAuthenticatedSession();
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
    const plaintext = extractApiKey(req);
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
    if (validation.ownerType === "system_account") {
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
      member:
        validation.ownerType === "user"
          ? await this.authContextService.findWorkspaceMember(
              validation.user,
              workspace,
            )
          : workspace?.id === validation.workspace.id
            ? validation.member
            : null,
    };
  }

  private async findSelectedWorkspace(req: Request): Promise<Workspace | null> {
    if (!resolveAuthFeatures(this.options).workspace) {
      return null;
    }
    const header = req.headers["x-workspace"];
    if (Array.isArray(header) && header.length !== 1) {
      throw new BadRequestException("Invalid workspace selector");
    }
    const selector = (
      (Array.isArray(header) ? header[0] : header) ??
      cookies().get("workspace")?.value
    )?.trim();
    if (!selector) {
      return null;
    }
    if (z.uuid().safeParse(selector).success) {
      return await this.em.findOne(Workspace, { id: selector });
    }
    const parsed = urlIdentifierSchema.safeParse(selector);
    if (!parsed.success) {
      throw new BadRequestException("Invalid workspace slug");
    }
    return await this.em.findOne(Workspace, { slug: parsed.data });
  }
}
