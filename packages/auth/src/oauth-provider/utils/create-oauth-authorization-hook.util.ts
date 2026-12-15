import { getOAuthProviderState } from "@better-auth/oauth-provider";
import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
} from "better-auth/api";

/**
 * Prepares a workspace authorization request before Better Auth signs it.
 * @returns A hook that requires a resource and translates stale sessions into login prompts.
 */
export function createOAuthAuthorizationHook() {
  return createAuthMiddleware(async (ctx) => {
    // Better Auth dispatches authorize again when resuming a signed consent.
    if (ctx.path !== "/oauth2/authorize" || (await getOAuthProviderState())) {
      return;
    }
    const source = ctx.method === "POST" ? "body" : "query";
    const params = ctx[source];
    // Without a resource Better Auth issues an opaque token instead of a workspace JWT.
    if (!params?.resource) {
      throw new APIError("BAD_REQUEST", {
        error: "invalid_target",
        error_description: "A workspace resource is required",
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
