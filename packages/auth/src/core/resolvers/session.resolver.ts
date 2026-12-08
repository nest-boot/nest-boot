import {
  Args,
  ID,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";

import { AuthSession } from "../decorators/auth-session.decorator.js";
import { Session } from "../entities/session.entity.js";
import { User } from "../entities/user.entity.js";
import { SessionService } from "../services/session.service.js";

/** Self-service session inspection and revocation. */
@Resolver(() => Session)
export class SessionResolver {
  /**
   * Creates this resolver.
   * @param sessionService - Self-service session operations.
   */
  constructor(private readonly sessionService: SessionService) {}

  /**
   * Returns the session represented by the current request.
   * @param currentSession - Session represented by the current request.
   * @returns Current authenticated session, or null.
   */
  @Query(() => Session, {
    nullable: true,
    description:
      "Returns the session authenticating the current request, or null when authenticated via an API key or unauthenticated.",
  })
  currentSession(
    @AuthSession() currentSession: Session | null,
  ): Session | null {
    return currentSession;
  }

  /**
   * Whether the parent session is making the current request.
   * @param session - Session whose metadata is being accessed.
   * @param currentSession - Session represented by the current request.
   * @returns Whether the parent session is the current request's session.
   */
  @ResolveField(() => Boolean, {
    description:
      "Whether this session record is the session authenticating the current request.",
  })
  current(
    @Parent() session: Session,
    @AuthSession() currentSession: Session | null,
  ): boolean {
    return session.id === currentSession?.id;
  }

  /**
   * Revokes one active session owned by the authenticated user.
   * @param id - Identifier of the record to access.
   * @returns Whether the selected session was revoked successfully.
   */
  @Mutation(() => Boolean, {
    description:
      "Revokes a single active session belonging to the current authenticated user by UUID.",
  })
  async revokeCurrentUserSession(
    @Args("id", {
      type: () => ID,
      description: "The UUID of the current user's session to revoke.",
    })
    id: string,
  ): Promise<boolean> {
    return await this.sessionService.revokeCurrentUserSession(id);
  }

  /**
   * Revokes every active session except the current session.
   * @returns Whether the other sessions were revoked successfully.
   */
  @Mutation(() => Boolean, {
    description:
      "Revokes all active sessions belonging to the current user except the session making this request.",
  })
  async revokeCurrentUserOtherSessions(): Promise<boolean> {
    return await this.sessionService.revokeCurrentUserOtherSessions();
  }

  /**
   * Revokes every active session owned by the authenticated user.
   * @returns Whether the user's sessions were revoked successfully.
   */
  @Mutation(() => Boolean, {
    description:
      "Revokes every active session belonging to the current authenticated user, including the current session.",
  })
  async revokeCurrentUserSessions(): Promise<boolean> {
    return await this.sessionService.revokeCurrentUserSessions();
  }

  /**
   * Administrator that started the parent impersonation session.
   * @param session - Session whose metadata is being accessed.
   * @returns Identifier of the impersonating administrator, or null.
   */
  @ResolveField(() => ID, {
    nullable: true,
    description:
      "UUID of the platform administrator who created this impersonation session, or null for normal sessions.",
  })
  impersonatedById(@Parent() session: Session): string | null {
    return session.impersonatedBy ? String(session.impersonatedBy.id) : null;
  }

  /**
   * Resolves the administrator after Service-level profile authorization.
   * @param session - Session whose metadata is being accessed.
   * @returns Administrator who started impersonation, or null.
   */
  @ResolveField(() => User, {
    nullable: true,
    description:
      "The platform administrator user who started this impersonation session, or null for normal sessions or when unreadable.",
  })
  async impersonatedBy(@Parent() session: Session): Promise<User | null> {
    return await this.sessionService.getSessionImpersonator(session);
  }
}
