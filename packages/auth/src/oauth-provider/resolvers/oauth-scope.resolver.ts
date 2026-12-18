import { Query, Resolver } from "@nest-boot/graphql";
import { Inject } from "@nestjs/common";

import { MODULE_OPTIONS_TOKEN } from "../../auth.constants.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { OAuthScopeOption } from "../dtos/oauth-scope-option.object.js";
import { resolveOAuthScopes } from "../utils/resolve-oauth-scopes.util.js";

/** Exposes the provider's scope catalog to the consent page. */
@Resolver()
export class OAuthScopeResolver {
  constructor(
    @Inject(MODULE_OPTIONS_TOKEN) private readonly options: AuthModuleOptions,
  ) {}

  /**
   * Lists configured scopes in the provider's display order.
   * @returns GraphQL scope identifiers paired with OAuth protocol values.
   */
  @Query(() => [OAuthScopeOption], {
    description:
      "Lists supported workspace OAuth scopes and their protocol values.",
  })
  oauthScopes(): OAuthScopeOption[] {
    return resolveOAuthScopes(this.options).map((scope) => ({
      scope,
      value: scope,
    }));
  }
}
