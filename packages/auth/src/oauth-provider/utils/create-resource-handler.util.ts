import { metadataResponse } from "@better-auth/oauth-provider";
import { oauthProviderResourceClient } from "@better-auth/oauth-provider/resource-client";
import type { Auth } from "better-auth";

import type { ResolvedOAuthProviderOptions } from "../types/resolved-oauth-provider-options.type.js";
import { oauthResourcePermissions } from "./oauth-resource-permissions.util.js";

/**
 * Serves RFC 9728 discovery for registered resources alongside Better Auth's issuer routes.
 * @param auth - OAuth authorization server.
 * @param options - Public resource identifier and delegated workspace permissions.
 * @param jwksPath - Site-relative path of the public JWKS controller.
 * @returns A Fetch handler for discovery and Better Auth requests.
 */
export function createResourceHandler(
  auth: Auth,
  options: ResolvedOAuthProviderOptions,
  jwksPath: string,
): Auth["handler"] {
  const { getProtectedResourceMetadata } =
    oauthProviderResourceClient(auth).getActions();
  const discovery = "/.well-known/oauth-authorization-server";
  const root = "/.well-known/oauth-protected-resource";
  const resources = new Map(
    options.resources.map((resource) => {
      const path = new URL(resource.identifier).pathname;
      return [path === "/" ? root : root + path, resource];
    }),
  );
  return async (request) => {
    const pathname = new URL(request.url).pathname;
    const resource = resources.get(pathname);
    if (!resource && (pathname === root || pathname.startsWith(root + "/"))) {
      return new Response(null, { status: 404 });
    }
    if (!resource) {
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
      const jwksUrl = new URL(document.issuer);
      jwksUrl.pathname = jwksPath;
      return metadataResponse(
        {
          ...document,
          jwks_uri: jwksUrl.href,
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
      resource: resource.identifier,
      resource_name: resource.name,
      bearer_methods_supported: ["header"],
      scopes_supported: oauthResourcePermissions(
        options.allowedPermissions,
        resource,
      ),
    });
    const response = metadataResponse(metadata);
    return request.method === "HEAD"
      ? new Response(null, { headers: response.headers })
      : response;
  };
}
