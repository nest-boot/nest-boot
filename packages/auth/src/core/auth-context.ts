import { EntityManager } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";
import { Inject, Injectable, Optional } from "@nestjs/common";

import { ApiKey } from "../api-key/entities/api-key.entity.js";
import type { ApiKeyObject } from "../api-key/objects/api-key.object.js";
import type { ApiKeyRecord } from "../api-key/types/api-key-record.type.js";
import { getCurrentApiKey } from "../api-key/utils/get-current-api-key.util.js";
import { MODULE_OPTIONS_TOKEN } from "../auth.module-definition.js";
import { AuthAbility } from "../common/auth.ability.js";
import { invalidateRequestPermissions } from "../common/utils/invalidate-request-permissions.util.js";
import { Workspace } from "../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../workspace/entities/workspace-member.entity.js";
import { resolveAuthWorkspace } from "../workspace/utils/resolve-auth-workspace.util.js";
import { resolveRequestWorkspaceMember } from "../workspace/utils/resolve-request-workspace-member.util.js";
import { SELECTED_WORKSPACE } from "./constants/auth.constants.js";
import { Session } from "./entities/session.entity.js";
import { User } from "./entities/user.entity.js";
import type { AuthContextPatch } from "./interfaces/auth-context-patch.interface.js";
import type { AuthModuleOptions } from "./interfaces/auth-module-options.interface.js";
import { buildRequestAbility } from "./utils/build-request-ability.util.js";
import { clearAuthenticationContext } from "./utils/clear-authentication-context.util.js";

/** Request identity and its authorization/database projections. No request state lives on the singleton. */
@Injectable()
export class AuthContext {
  constructor(
    private readonly em: EntityManager,
    @Optional()
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options: AuthModuleOptions = {},
  ) {}

  /**
   * Current authenticated user.
   * @returns Authenticated user, or `null` when absent.
   */
  get user(): User | null {
    return RequestContext.isActive()
      ? (RequestContext.get(User) ?? null)
      : null;
  }

  /**
   * Current authenticated browser session.
   * @returns Authenticated session, or `null` when absent.
   */
  get session(): Session | null {
    return RequestContext.isActive()
      ? (RequestContext.get(Session) ?? null)
      : null;
  }

  /**
   * Current authenticating API key.
   * @returns Authenticating API key, or `null` when absent.
   */
  get apiKey(): ApiKeyRecord | null {
    return getCurrentApiKey();
  }

  /**
   * Authenticated workspace scope established from the current identity and effective grants.
   * @returns Authenticated workspace, or `null` without effective workspace access.
   */
  get workspace(): Workspace | null {
    return resolveAuthWorkspace(this.options);
  }

  /**
   * Independently selected workspace target.
   * @returns Selected workspace, or `null` when unset.
   */
  get selectedWorkspace(): Workspace | null {
    return RequestContext.isActive()
      ? (RequestContext.get<Workspace>(SELECTED_WORKSPACE) ?? null)
      : null;
  }

  /**
   * Current active workspace member.
   * @returns Active workspace member, or `null` when absent.
   */
  get member(): WorkspaceMember | null {
    return resolveRequestWorkspaceMember();
  }

  /**
   * Prepared CASL ability in the active request context.
   * @returns Prepared CASL ability, or `null` when unset.
   */
  get ability(): AuthAbility | null {
    return RequestContext.isActive()
      ? (RequestContext.get(AuthAbility) ?? null)
      : null;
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
    this.requestManager.setSessionContext(this.databaseScope());
    this.refresh();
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
      const current = this.requestManager.getSessionContext();
      const scope = this.databaseScope();
      if (
        current &&
        (current.role !== scope.role ||
          Object.entries(scope.variables).some(
            ([key, value]) => current.variables?.[key] !== value,
          ))
      ) {
        this.requestManager.setSessionContext(scope);
      }
      this.refresh();
    } catch (error) {
      this.clear();
      throw error;
    }
  }

  /** Rebuilds derived workspace scope and CASL ability from the active request identity. */
  refresh(): void {
    if (!RequestContext.isActive()) {
      return;
    }
    invalidateRequestPermissions();
    const workspace = this.workspace;
    if (workspace) {
      RequestContext.set(Workspace, workspace);
    } else {
      RequestContext.delete(Workspace);
    }
    RequestContext.delete(AuthAbility);
    RequestContext.set(AuthAbility, buildRequestAbility(this.options));
  }

  /** Clears all request authentication state and resets database RLS to anonymous. */
  clear(): void {
    if (RequestContext.isActive()) {
      if (!RequestContext.get(EntityManager)) {
        RequestContext.set(EntityManager, this.requestManager);
      }
      clearAuthenticationContext();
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
    if (this.apiKey?.ownerType === "workspace_member") {
      this.clear();
    } else {
      this.update({ member: null });
    }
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
        RequestContext.set<ApiKeyObject>(ApiKey, patch.apiKey);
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

  private databaseScope() {
    const user = this.user;
    const apiKey = this.apiKey;
    const selectedWorkspace = this.selectedWorkspace;
    const member = resolveRequestWorkspaceMember();
    const authenticated = Boolean(user ?? apiKey);
    return {
      role: authenticated ? "authenticated" : "anonymous",
      variables: {
        "app.auth.user.id": user?.id ?? "",
        "app.auth.workspace.id": this.workspace?.id ?? "",
        "app.auth.workspace_member.id": member?.id ?? "",
        "app.selected.workspace.id": selectedWorkspace?.id ?? "",
      },
    };
  }
}
