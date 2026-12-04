import { IS_PUBLIC_KEY } from "@nest-boot/common";
import { RequestContext } from "@nest-boot/request-context";
import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Observable } from "rxjs";

import { getCurrentApiKey } from "../api-key/utils/get-current-api-key.util.js";
import { AuthContext } from "./auth-context.js";
import { Session } from "./entities/session.entity.js";

/** Guard that enforces request authentication, honors `@Public()`, and prepares `AuthAbility`. */
@Injectable()
export class AuthGuard implements CanActivate {
  /**
   * Creates the authentication guard.
   * @param reflector - Nest metadata reflector.
   * @param authContext - Current request authentication context.
   */
  constructor(
    protected readonly reflector: Reflector,
    private readonly authContext: AuthContext,
  ) {}

  /**
   * Enforces authentication on non-public routes and initializes the request `AuthAbility`.
   * @param context - Current Nest execution context.
   * @returns `true` when the request is allowed to proceed.
   */
  canActivate(
    context: ExecutionContext,
  ): boolean | Promise<boolean> | Observable<boolean> {
    const authenticated = this.isAuthenticated();
    if (!this.isPublic(context) && !authenticated) {
      throw new UnauthorizedException("Authentication is required");
    }

    if (authenticated) {
      this.authContext.getAbility();
    }
    return true;
  }

  /** Rebuilds the ability after an explicit sign-in changes the request identity. */
  refreshAbility(): void {
    this.authContext.refresh();
  }

  /**
   * Determines whether the current route is marked as public.
   * @param context - Current Nest execution context.
   * @returns `true` when authentication is not required.
   */
  protected isPublic(context: ExecutionContext): boolean {
    return !!this.reflector.getAllAndOverride(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
  }

  /**
   * Determines whether the request has a session or an API key.
   * @returns `true` when the request is authenticated.
   */
  protected isAuthenticated(): boolean {
    if (!RequestContext.isActive()) {
      return false;
    }
    return !!RequestContext.get(Session) || !!getCurrentApiKey();
  }
}
