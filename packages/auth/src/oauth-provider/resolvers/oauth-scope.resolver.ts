import { Query, Resolver } from "@nest-boot/graphql";

import { OAuthScopeOption } from "../dtos/oauth-scope-option.object.js";
import { OAuthScope } from "../enums/oauth-scope.enum.js";

/** Exposes the provider's scope catalog to the consent page. */
@Resolver()
export class OAuthScopeResolver {
  /**
   * Lists configured scopes in the provider's display order.
   * @returns GraphQL scope identifiers paired with OAuth protocol values.
   */
  @Query(() => [OAuthScopeOption], {
    description:
      "Lists supported workspace OAuth scopes and their protocol values.",
  })
  oauthScopes(): OAuthScopeOption[] {
    return Object.values(OAuthScope).map((scope) => ({ scope, value: scope }));
  }
}
