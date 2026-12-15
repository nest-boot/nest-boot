import { getOAuthProviderState } from "@better-auth/oauth-provider";
import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
} from "better-auth/api";

import type { OAuthResourceOptions } from "../interfaces/oauth-resource-options.interface.js";

/**
 * Prepares a workspace authorization request before Better Auth signs it.
 * @param resources - Resources available for workspace grants.
 * @returns A hook that requires a resource and translates stale sessions into login prompts.
 */
export function createOAuthAuthorizationHook(
  resources: readonly OAuthResourceOptions[],
) {
  return createAuthMiddleware(async (ctx) => {
    // Better Auth dispatches authorize again when resuming a signed consent.
    if (ctx.path !== "/oauth2/authorize" || (await getOAuthProviderState())) {
      return;
    }
    const source = ctx.method === "POST" ? "body" : "query";
    const params = ctx[source];
    // Without a resource Better Auth issues an opaque token instead of a workspace JWT.
    const resource = resources.find(
      ({ identifier }) => identifier === params?.resource,
    );
    if (!resource) {
      throw new APIError("BAD_REQUEST", {
        error: "invalid_target",
        error_description: "A single registered workspace resource is required",
      });
    }

    const allowed = resource.allowedScopes;
    if (
      allowed &&
      typeof params.scope === "string" &&
      params.scope.split(" ").some((scope: string) => !allowed.includes(scope))
    ) {
      throw new APIError("BAD_REQUEST", {
        error: "invalid_scope",
        error_description: "Requested scope is unavailable for this resource",
      });
    }
    const { max_age, prompt } = params;
    const prompts = typeof prompt === "string" ? prompt.split(" ") : [];
    if (
      max_age === undefined ||
      prompts.includes("login") ||
      prompts.includes("none")
    ) {
      return;
    }

    // GraphQL sign-in bypasses the provider's sign-in hook. Only a signed
    // login prompt lets Better Auth consume max_age on return to consent.
    const maxAge = Number(max_age);
    if (maxAge > 0) {
      const session = await getSessionFromCtx(ctx);
      if (
        session &&
        Date.now() - session.session.createdAt.getTime() <= maxAge * 1000
      ) {
        return;
      }
    }
    return {
      context: { [source]: { prompt: [...prompts, "login"].join(" ") } },
    };
  });
}
