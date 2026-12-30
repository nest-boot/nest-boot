import { registerHooks } from "node:module";

// Only the Playwright backend preloads this module. Keep Better Auth's CIMD
// validation and persistence, replacing the public HTTPS transport alone.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@better-auth/cimd/node") {
      return { url: import.meta.url, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

export function fetchClientMetadataResource(
  input: RequestInfo | URL,
  init?: RequestInit,
) {
  const url = input instanceof Request ? input.url : String(input);
  const method =
    init?.method ?? (input instanceof Request ? input.method : "GET");
  if (url !== "https://client.example.org/mcp.json" || method !== "GET") {
    return new Response(null, { status: 404 });
  }
  return Response.json({
    client_id: url,
    client_name: "Example MCP client",
    redirect_uris: ["http://127.0.0.1:9876/callback"],
    application_type: "native",
    token_endpoint_auth_method: "none",
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
  });
}
