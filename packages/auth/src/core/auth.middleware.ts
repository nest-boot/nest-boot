import { EntityManager } from "@mikro-orm/core";
import { cookies, RequestContext } from "@nest-boot/request-context";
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

import { ApiKeyAuthenticationService } from "../api-key/services/api-key-authentication.service.js";
import { extractApiKey } from "../api-key/utils/extract-api-key.util.js";
import { MODULE_OPTIONS_TOKEN } from "../auth.module-definition.js";
import { urlIdentifierSchema } from "../common/constants/url-identifier.constants.js";
import { runAuthQuery } from "../common/utils/run-auth-query.util.js";
import { Workspace } from "../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../workspace/entities/workspace-member.entity.js";
import { AuthContextManager } from "./auth-context.manager.js";
import { SELECTED_WORKSPACE } from "./constants/auth.constants.js";
import { Session } from "./entities/session.entity.js";
import { User } from "./entities/user.entity.js";
import type { AuthContextPatch } from "./interfaces/auth-context-patch.interface.js";
import type { AuthModuleOptions } from "./interfaces/auth-module-options.interface.js";
import { SessionService } from "./services/session.service.js";

/** Builds the complete authentication context for an incoming request. */
@Injectable()
export class AuthMiddleware implements NestMiddleware {
  /** Requires identity-changing writes to commit before restaging request authorization. */
  assertAuthenticationCanChange(): void {
    if (this.em.isInTransaction()) {
      throw new BadRequestException(
        "Change request authentication outside an active transaction",
      );
    }
  }

  /** Clears the current credential after a successful sign-out. */
  clearAuthentication(): void {
    this.authContextManager.clear();
  }

  /**
   * Clears a session revoked by an authentication write, without falling back to another credential.
   * @returns Result of the authorized operation.
   */
  async revalidateCurrentSession(): Promise<void> {
    const current = RequestContext.isActive()
      ? RequestContext.get(Session)
      : null;
    if (!current) {
      return;
    }
    try {
      const session = await this.em.findOne(
        Session,
        {
          id: current.id,
          token: current.token,
          expiresAt: { $gt: new Date() },
        },
        { refresh: true },
      );
      if (!session) {
        this.authContextManager.clear();
      }
    } catch (error) {
      this.authContextManager.clear();
      throw error;
    }
  }

  /**
   * Reloads a profile written by Better Auth without changing its authentication method.
   * @returns Result of the authorized operation.
   */
  async refreshCurrentUser(): Promise<void> {
    const current = RequestContext.isActive() ? RequestContext.get(User) : null;
    if (!current) {
      return;
    }
    try {
      const user = await this.em.findOne(
        User,
        { id: current.id },
        { refresh: true },
      );
      if (!user) {
        throw new UnauthorizedException(
          "The current user is no longer available",
        );
      }
      this.authContextManager.update({ user });
    } catch (error) {
      this.authContextManager.clear();
      throw error;
    }
  }

  /**
   * Adopts a newly issued session, rebuilding workspace membership and RLS scope.
   * @param token - Token used to identify the requested value.
   * @returns Persisted user associated with the authenticated session.
   */
  async authenticateSession(token: string): Promise<User> {
    const data = await runAuthQuery(this.em, async (em) => {
      const session = await em.findOne(Session, {
        token,
        expiresAt: { $gt: new Date() },
      });
      const user = session
        ? await em.findOne(User, { id: session.user.id })
        : null;
      return { session, user };
    });
    if (
      !data.session ||
      !data.user ||
      (data.user.banned &&
        (!data.user.banExpiresAt || data.user.banExpiresAt > new Date()))
    ) {
      throw new UnauthorizedException("The new session is not valid");
    }
    try {
      const workspace = RequestContext.isActive()
        ? (RequestContext.get<Workspace>(SELECTED_WORKSPACE) ?? null)
        : null;
      const member = await this.findWorkspaceMember(data.user, workspace);
      this.authContextManager.initialize({
        apiKey: null,
        user: data.user,
        session: data.session,
        selectedWorkspace: workspace,
        member,
      });
    } catch (error) {
      this.authContextManager.clear();
      throw error;
    }
    return data.user;
  }
  /**
   * Hydrates only the user returned by a successful registration without issuing an identity.
   * @param id - Identifier of the record to access.
   * @returns Persisted user associated with the session result.
   * @internal
   */
  async resolveRegisteredUser(id: string): Promise<User> {
    return await runAuthQuery(this.em, (em) => em.findOneOrFail(User, { id }));
  }

  /**
   * Creates the authentication-context middleware.
   * @param options - Authentication module configuration.
   * @param sessionService - Service for session queries and revocation.
   * @param apiKeyAuthenticationService - Service for validating or managing API keys.
   * @param em - Entity manager used for persistence.
   * @param authContextManager - Internal authentication context manager.
   */
  constructor(
    @Optional()
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options: AuthModuleOptions = {},
    private readonly sessionService: SessionService,
    private readonly apiKeyAuthenticationService: ApiKeyAuthenticationService,
    private readonly em: EntityManager,
    private readonly authContextManager: AuthContextManager,
  ) {}

  /**
   * Resolves workspace, credentials, and membership in their required order.
   * @param req - Incoming HTTP request.
   * @param _res - Outgoing HTTP response.
   * @param next - Next handler in the Nest execution chain.
   */
  async use(req: Request, _res: Response, next: NextFunction) {
    try {
      this.authContextManager.initialize(await this.resolveIdentity(req));
      next();
    } catch (error) {
      try {
        this.authContextManager.clear();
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
        member: await this.findWorkspaceMember(session.user, workspace),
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
          ? await this.findWorkspaceMember(validation.user, workspace)
          : workspace?.id === validation.workspace.id
            ? validation.member
            : null,
    };
  }

  private async findSelectedWorkspace(req: Request): Promise<Workspace | null> {
    if (this.options.workspace?.enabled !== true) {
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

  private async findWorkspaceMember(
    user: User,
    workspace: Workspace | null,
  ): Promise<WorkspaceMember | null> {
    if (this.options.workspace?.enabled !== true || !workspace) {
      return null;
    }
    return await runAuthQuery(this.em, (em) =>
      em.findOne(WorkspaceMember, { status: "ACTIVE", user, workspace }),
    );
  }
}
