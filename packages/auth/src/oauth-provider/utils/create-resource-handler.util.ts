import { metadataResponse } from "@better-auth/oauth-provider";
import { oauthProviderResourceClient } from "@better-auth/oauth-provider/resource-client";
import { DEFAULT_JWKS_PATH } from "@nest-boot/jwt";
import type { Auth } from "better-auth";

import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";

/**
 * Serves RFC 9728 discovery for this resource alongside Better Auth's issuer routes.
 * @param auth - OAuth authorization server.
 * @param options - Public resource identifier and delegated workspace permissions.
 * @returns A Fetch handler for discovery and Better Auth requests.
 */
export function createResourceHandler(
  auth: Auth,
  options: NonNullable<AuthModuleOptions["oauthProvider"]>,
): Auth["handler"] {
  const { getProtectedResourceMetadata } =
    oauthProviderResourceClient(auth).getActions();
  const discovery = "/.well-known/oauth-authorization-server";
  const root = "/.well-known/oauth-protected-resource";
  const path = root + new URL(options.resource).pathname;
  return async (request) => {
    const pathname = new URL(request.url).pathname;
    if (pathname !== root && pathname !== path) {
      const response = await auth.handler(request);
      if (
        request.method !== "GET" ||
        !response.ok ||
        !(pathname.startsWith(discovery + "/") || pathname.endsWith(discovery))
      ) {
        return response;
      }
      // A remoteUrl would also switch the provider's in-process verifier to HTTP.
      const document = (await response.json()) as { issuer: string };
      return metadataResponse(
        {
          ...document,
          jwks_uri: new URL(DEFAULT_JWKS_PATH, document.issuer).href,
        },
        response.headers,
      );
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, {
        status: 405,
        headers: { Allow: "GET, HEAD" },
      });
    }
    const metadata = await getProtectedResourceMetadata({
      resource: options.resource,
      bearer_methods_supported: ["header"],
      scopes_supported: [...options.allowedPermissions],
    });
    const response = metadataResponse(metadata);
    return request.method === "HEAD"
      ? new Response(null, { headers: response.headers })
      : response;
  };
}
