import { RequestContext } from "@nest-boot/request-context";
import { Inject, Injectable, Optional } from "@nestjs/common";

import type { ApiKeyRecord } from "../api-key/types/api-key-record.type.js";
import { getCurrentApiKey } from "../api-key/utils/get-current-api-key.util.js";
import { MODULE_OPTIONS_TOKEN } from "../auth.module-definition.js";
import { AuthAbility } from "../common/auth.ability.js";
import type { Workspace } from "../workspace/entities/workspace.entity.js";
import type { WorkspaceMember } from "../workspace/entities/workspace-member.entity.js";
import { resolveAuthWorkspace } from "../workspace/utils/resolve-auth-workspace.util.js";
import { resolveRequestWorkspaceMember } from "../workspace/utils/resolve-request-workspace-member.util.js";
import { SELECTED_WORKSPACE } from "./constants/auth.constants.js";
import { Session } from "./entities/session.entity.js";
import { User } from "./entities/user.entity.js";
import type { AuthModuleOptions } from "./interfaces/auth-module-options.interface.js";

/** Read-only view of the current request identity and authorization context. No request state lives on the singleton. */
@Injectable()
export class AuthContext {
  constructor(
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
}
