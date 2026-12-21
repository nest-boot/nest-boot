import { EntityManager } from "@mikro-orm/core";
import { nullOnInvalidId } from "@nest-boot/database";
import { RequestContext } from "@nest-boot/request-context";
import {
  BadRequestException,
  Inject,
  Injectable,
  Optional,
  UnauthorizedException,
} from "@nestjs/common";

import { ApiKey } from "../../api-key/entities/api-key.entity.js";
import type { ApiKeyRecord } from "../../api-key/types/api-key-record.type.js";
import { MODULE_OPTIONS_TOKEN } from "../../auth.constants.js";
import { AuthAbility } from "../../common/auth.ability.js";
import { urlIdentifierSchema } from "../../common/constants/url-identifier.constants.js";
import { getCurrentAccessCredential } from "../../common/utils/get-current-access-credential.util.js";
import { invalidateRequestPermissions } from "../../common/utils/invalidate-request-permissions.util.js";
import { isWorkspaceCredential } from "../../common/utils/is-workspace-credential.util.js";
import { runAuthQuery } from "../../common/utils/run-auth-query.util.js";
import { OAUTH_GRANT } from "../../oauth-provider/constants/oauth-provider.constants.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { WorkspaceRepository } from "../../workspace/repositories/workspace.repository.js";
import { WorkspaceMemberRepository } from "../../workspace/repositories/workspace-member.repository.js";
import { resolveAuthWorkspace } from "../../workspace/utils/resolve-auth-workspace.util.js";
import { resolveRequestWorkspaceMember } from "../../workspace/utils/resolve-request-workspace-member.util.js";
import { SELECTED_WORKSPACE } from "../constants/auth.constants.js";
import { Session } from "../entities/session.entity.js";
import { User } from "../entities/user.entity.js";
import type { AuthContextPatch } from "../interfaces/auth-context-patch.interface.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";
import { SessionRepository } from "../repositories/session.repository.js";
import { UserRepository } from "../repositories/user.repository.js";
import { buildRequestAbility } from "../utils/build-request-ability.util.js";
import { clearAuthenticationContext } from "../utils/clear-authentication-context.util.js";
import { isUserBanned } from "../utils/is-user-banned.util.js";
import { setAuthSession } from "../utils/set-auth-session.util.js";

/**
 * Internal coordinator synchronizing request identity, database RLS scope, CASL ability,
 * and post-authentication session/user transitions.
 * Not exported from `@nest-boot/auth`; external callers read `RequestContext.get` / `RequestContext.getOrThrow`.
 * @internal
 */
@Injectable()
export class AuthContextService {
  /**
   * Creates the internal authentication context coordinator.
   * @param workspaceRepository - Selected workspace lookup.
   * @param sessionRepository - Repository for session records.
   * @param userRepository - Repository for user records.
   * @param workspaceMemberRepository - Repository for workspace member records.
   * @param em - Entity manager used for persistence and RLS session staging.
   * @param options - Authentication module configuration.
   */
  constructor(
    @Inject(WorkspaceRepository)
    private readonly workspaceRepository: WorkspaceRepository | null,
    private readonly sessionRepository: SessionRepository,
    private readonly userRepository: UserRepository,
    @Inject(WorkspaceMemberRepository)
    private readonly workspaceMemberRepository: WorkspaceMemberRepository | null,
    private readonly em: EntityManager,
    @Optional()
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options: AuthModuleOptions = {},
  ) {}

  /**
   * @param selector - Workspace ID or slug selected by the request.
   * @returns A matching workspace visible to the current manager.
   */
  async findSelectedWorkspace(selector: string) {
    if (!this.workspaceRepository) {
      return null;
    }
    const parsed = urlIdentifierSchema.safeParse(selector);
    // Only text keys can also be valid slugs. Prefer an exact ID in that case.
    if (!parsed.success || this.options.primaryKey?.type === "text") {
      const workspace = await this.workspaceRepository
        .findOne({ id: selector })
        .catch((error: unknown) => {
          nullOnInvalidId(error);
          throw new BadRequestException("Invalid workspace slug");
        });
      if (workspace || !parsed.success) {
        return workspace;
      }
    }
    return await this.workspaceRepository.findOne({ slug: parsed.data });
  }

  /** Requires identity-changing writes to commit before restaging request authorization. */
  assertCanChange(): void {
    if (this.em.isInTransaction()) {
      throw new BadRequestException(
        "Change request authentication outside an active transaction",
      );
    }
  }

  /**
   * Initializes a fully resolved identity, database RLS scope, and ability before request handling.
   * @param identity - Identity values to publish.
   */
  initialize(identity: AuthContextPatch): void {
    if (!RequestContext.isActive()) {
      return;
    }
    this.assign(identity);
    const derived = this.syncContextScope();
    setAuthSession(this.requestManager, this.databaseScope(derived));
    RequestContext.set(AuthAbility, buildRequestAbility(this.options, derived));
  }

  /**
   * Applies a partial identity update after a service persists changes, syncing RLS and ability.
   * Clears authentication fail-closed if synchronization fails.
   * @param patch - Partial identity values to update.
   */
  update(patch: AuthContextPatch): void {
    if (!RequestContext.isActive()) {
      return;
    }
    this.assign(patch);
    try {
      const derived = this.syncContextScope();
      const current = this.requestManager.getSessionContext();
      const scope = this.databaseScope(derived);
      if (
        current &&
        (current.role !== scope.role ||
          Object.entries(scope.variables).some(
            ([key, value]) => current.variables?.[key] !== value,
          ))
      ) {
        setAuthSession(this.requestManager, scope);
      }
      RequestContext.set(
        AuthAbility,
        buildRequestAbility(this.options, derived),
      );
    } catch (error) {
      this.clear();
      throw error;
    }
  }

  /** Rebuilds derived workspace member, workspace scope, and CASL ability from the active request identity. */
  refresh(): void {
    if (!RequestContext.isActive()) {
      return;
    }
    invalidateRequestPermissions();
    RequestContext.delete(AuthAbility);
    const derived = this.syncContextScope();
    RequestContext.set(AuthAbility, buildRequestAbility(this.options, derived));
  }

  /** Clears all request authentication state and resets database RLS to anonymous. */
  clear(): void {
    if (RequestContext.isActive()) {
      clearAuthenticationContext(this.requestManager);
    }
  }

  /** Clears a deleted workspace selection and its associated authenticated membership. */
  clearWorkspace(): void {
    if (!RequestContext.isActive()) {
      return;
    }
    RequestContext.delete(SELECTED_WORKSPACE);
    this.clearMember();
  }

  /** Revokes active workspace membership without changing the independently selected target. */
  clearMember(): void {
    if (isWorkspaceCredential(getCurrentAccessCredential())) {
      this.clear();
    } else {
      this.update({ member: null });
    }
  }

  /**
   * Adopts a newly issued session, rebuilding workspace membership, RLS scope, and ability.
   * @param token - Issued session token to adopt.
   * @returns Persisted user associated with the authenticated session.
   */
  async adoptSession(token: string): Promise<User> {
    const data = await runAuthQuery(this.em, async () => {
      const session = await this.sessionRepository.findOne({
        token,
        expiresAt: { $gt: new Date() },
      });
      const user = session
        ? await this.userRepository.findOne({ id: session.user.id })
        : null;
      return { session, user };
    });
    if (!data.session || !data.user || isUserBanned(data.user)) {
      throw new UnauthorizedException("The new session is not valid");
    }
    try {
      const workspace = RequestContext.isActive()
        ? (RequestContext.get<Workspace>(SELECTED_WORKSPACE) ?? null)
        : null;
      const member = await this.findWorkspaceMember(data.user, workspace);
      this.initialize({
        apiKey: null,
        user: data.user,
        session: data.session,
        selectedWorkspace: workspace,
        member,
      });
    } catch (error) {
      this.clear();
      throw error;
    }
    return data.user;
  }

  /**
   * Clears a session revoked by an authentication write without falling back to another credential.
   * @returns Resolves when session revalidation completes.
   */
  async revalidateSession(): Promise<void> {
    const current = RequestContext.isActive()
      ? RequestContext.get(Session)
      : null;
    if (!current) {
      return;
    }
    try {
      const session = await this.sessionRepository.findOne(
        {
          id: current.id,
          token: current.token,
          expiresAt: { $gt: new Date() },
        },
        { refresh: true },
      );
      if (!session) {
        this.clear();
      }
    } catch (error) {
      this.clear();
      throw error;
    }
  }

  /**
   * Reloads a user profile written by Better Auth without changing its authentication method.
   * @returns Resolves when the active user profile has been refreshed.
   */
  async reloadUser(): Promise<void> {
    const current = RequestContext.isActive() ? RequestContext.get(User) : null;
    if (!current) {
      return;
    }
    try {
      const user = await this.userRepository.findOne(
        { id: current.id },
        { refresh: true },
      );
      if (!user) {
        throw new UnauthorizedException(
          "The current user is no longer available",
        );
      }
      this.update({ user });
    } catch (error) {
      this.clear();
      throw error;
    }
  }

  /**
   * Finds the active workspace member for a user within the selected workspace when workspaces are enabled.
   * @param user - Authenticated user entity.
   * @param workspace - Selected workspace entity, if any.
   * @returns Active workspace membership or `null`.
   */
  async findWorkspaceMember(
    user: User,
    workspace: Workspace | null,
  ): Promise<WorkspaceMember | null> {
    const members = this.workspaceMemberRepository;
    if (
      !members ||
      this.options.features?.workspace?.enabled !== true ||
      !workspace
    ) {
      return null;
    }
    return await runAuthQuery(this.em, () =>
      members.findOne({ status: "ACTIVE", user, workspace }),
    );
  }

  /**
   * Hydrates only the user returned by a successful registration without issuing an identity.
   * @param id - Identifier of the newly registered user.
   * @returns Persisted user entity.
   */
  async loadRegisteredUser(id: string): Promise<User> {
    return await runAuthQuery(this.em, () =>
      this.userRepository.findOneOrFail({ id }),
    );
  }

  private get requestManager(): EntityManager {
    return RequestContext.isActive()
      ? (RequestContext.get(EntityManager) ?? this.em)
      : this.em;
  }

  private assign(patch: AuthContextPatch): void {
    if (!RequestContext.isActive()) {
      return;
    }
    if (patch.oauthGrant) {
      RequestContext.set(
        OAUTH_GRANT,
        Object.freeze({
          ...patch.oauthGrant,
          permissions: Object.freeze([...patch.oauthGrant.permissions]),
        }),
      );
    } else if ("apiKey" in patch || "session" in patch) {
      RequestContext.delete(OAUTH_GRANT);
    }
    if ("user" in patch) {
      if (patch.user) {
        RequestContext.set(User, patch.user);
      } else {
        RequestContext.delete(User);
      }
    }
    if ("session" in patch) {
      if (patch.session) {
        RequestContext.set(Session, patch.session);
      } else {
        RequestContext.delete(Session);
      }
    }
    if ("apiKey" in patch) {
      if (patch.apiKey) {
        RequestContext.set<ApiKeyRecord>(ApiKey, patch.apiKey);
      } else {
        RequestContext.delete(ApiKey);
      }
    }
    if ("selectedWorkspace" in patch) {
      if (patch.selectedWorkspace) {
        RequestContext.set(SELECTED_WORKSPACE, patch.selectedWorkspace);
      } else {
        RequestContext.delete(SELECTED_WORKSPACE);
      }
    }
    if ("member" in patch) {
      if (patch.member) {
        RequestContext.set(WorkspaceMember, patch.member);
      } else {
        RequestContext.delete(WorkspaceMember);
      }
    }
    invalidateRequestPermissions();
    RequestContext.delete(AuthAbility);
  }

  private syncContextScope(): {
    member: WorkspaceMember | null;
    workspace: Workspace | null;
  } {
    const member =
      this.options.features?.workspace?.enabled === true
        ? resolveRequestWorkspaceMember()
        : null;
    if (member) {
      RequestContext.set(WorkspaceMember, member);
    } else {
      RequestContext.delete(WorkspaceMember);
    }
    const workspace = resolveAuthWorkspace(this.options, member);
    if (workspace) {
      RequestContext.set(Workspace, workspace);
    } else {
      RequestContext.delete(Workspace);
    }
    return { member, workspace };
  }

  private databaseScope(derived: {
    member: WorkspaceMember | null;
    workspace: Workspace | null;
  }) {
    const user = RequestContext.isActive()
      ? (RequestContext.get(User) ?? null)
      : null;
    const selectedWorkspace = RequestContext.isActive()
      ? (RequestContext.get<Workspace>(SELECTED_WORKSPACE) ?? null)
      : null;
    const authenticated = Boolean(user ?? getCurrentAccessCredential());
    return {
      role: authenticated ? "authenticated" : "anonymous",
      variables: {
        "app.auth.user.id": user?.id ?? "",
        "app.auth.workspace.id": derived.workspace?.id ?? "",
        "app.auth.workspace_member.id": derived.member?.id ?? "",
        "app.selected.workspace.id": selectedWorkspace?.id ?? "",
      },
    };
  }
}
