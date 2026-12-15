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

import { getCurrentAccessCredential } from "../../common/utils/get-current-access-credential.util.js";
import { Session } from "../entities/session.entity.js";

/** Guard that enforces request authentication and honors `@Public()`. */
@Injectable()
export class AuthGuard implements CanActivate {
  /**
   * Creates the authentication guard.
   * @param reflector - Nest metadata reflector.
   */
  constructor(protected readonly reflector: Reflector) {}

  /**
   * Enforces authentication on non-public routes.
   * @param context - Current Nest execution context.
   * @returns `true` when the request is allowed to proceed.
   */
  canActivate(
    context: ExecutionContext,
  ): boolean | Promise<boolean> | Observable<boolean> {
    if (!this.isPublic(context) && !this.isAuthenticated()) {
      throw new UnauthorizedException("Authentication is required");
    }

    return true;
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
   * Determines whether the request has a session, an API key or an OAuth grant.
   * @returns `true` when the request is authenticated.
   */
  protected isAuthenticated(): boolean {
    if (!RequestContext.isActive()) {
      return false;
    }
    return !!RequestContext.get(Session) || !!getCurrentAccessCredential();
  }
}
