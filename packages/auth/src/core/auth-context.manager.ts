import { EntityManager } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";
import { Inject, Injectable, Optional } from "@nestjs/common";

import { ApiKey } from "../api-key/entities/api-key.entity.js";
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

/**
 * Internal coordinator synchronizing request identity, database RLS scope, and CASL ability.
 * Not exported from `@nest-boot/auth`; external callers read `RequestContext.get` / `RequestContext.getOrThrow`.
 * @internal
 */
@Injectable()
export class AuthContextManager {
  constructor(
    private readonly em: EntityManager,
    @Optional()
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options: AuthModuleOptions = {},
  ) {}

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
    this.requestManager.setSessionContext(this.databaseScope(derived));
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
        this.requestManager.setSessionContext(scope);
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
    if (getCurrentApiKey()?.ownerType === "workspace_member") {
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
      this.options.workspace?.enabled === true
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
    const apiKey = getCurrentApiKey();
    const selectedWorkspace = RequestContext.isActive()
      ? (RequestContext.get<Workspace>(SELECTED_WORKSPACE) ?? null)
      : null;
    const authenticated = Boolean(user ?? apiKey);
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
