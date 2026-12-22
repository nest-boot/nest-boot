import { randomUUID } from "node:crypto";
import {
  Client,
  StreamableHTTPClientTransport,
  UnauthorizedError,
} from "@modelcontextprotocol/client";
import { expect, test } from "@playwright/test";

import { registerUserByApi, testPassword } from "./utils/auth.js";
import { graphqlRequest } from "./utils/graphql.js";
import { uniqueSeed } from "./utils/unique.js";
import { createWorkspaceByApi } from "./utils/workspace.js";
import type {
  OAuthClientProvider,
  OAuthDiscoveryState,
  StoredOAuthClientInformation,
  StoredOAuthTokens,
} from "@modelcontextprotocol/client";

test("MCP uses CIMD and PKCE to read only the authorized workspace", async ({
  page,
}) => {
  const email = uniqueSeed("mcp") + "@example.com";
  await registerUserByApi(page.request, { name: "MCP user", email });
  async function createWorkspaceWithIssue(name: string) {
    const workspace = await createWorkspaceByApi(page, name);
    const headers = { "x-workspace": workspace.id };
    const { selectedWorkspace } = await graphqlRequest<{
      selectedWorkspace: {
        issueStatuses: { edges: Array<{ node: { id: string } }> };
      };
    }>(
      page.request,
      "query { selectedWorkspace { issueStatuses(first: 1) { edges { node { id } } } } }",
      {},
      headers,
    );
    const statusId = selectedWorkspace.issueStatuses.edges[0].node.id;
    const { issueCreate } = await graphqlRequest<{
      issueCreate: { id: string };
    }>(
      page.request,
      "mutation ($input: IssueCreateInput!) { issueCreate(input: $input) { id } }",
      { input: { title: name, statusId } },
      headers,
    );
    return issueCreate.id;
  }
  const issueId = await createWorkspaceWithIssue("MCP workspace");
  const otherIssueId = await createWorkspaceWithIssue("Other workspace");
  await page.context().clearCookies();

  const endpoint = new URL(
    "/mcp",
    process.env.CLIENT_E2E_URL ?? "http://127.0.0.1:3100",
  );
  const issuerOrigin = endpoint.origin;
  const redirectUrl = "http://127.0.0.1:9876/callback";
  const clientMetadataUrl = "https://client.example.org/mcp.json";
  const { createTransport, getAuthorizationUrl, state } = createMcpSession(
    endpoint,
    issuerOrigin,
    clientMetadataUrl,
    redirectUrl,
  );
  const app = { name: "example-mcp-client", version: "1.0.0" };
  const unauthenticated = new Client(app);
  const transport = createTransport();
  try {
    await expect(async () => {
      await unauthenticated.connect(transport);
      await unauthenticated.listTools();
    }).rejects.toBeInstanceOf(UnauthorizedError);
    const authorize = getAuthorizationUrl();
    expect(authorize.origin).toBe(issuerOrigin);
    expect(authorize.searchParams.get("client_id")).toBe(clientMetadataUrl);
    expect(authorize.searchParams.get("resource")).toBe(endpoint.href);
    expect(authorize.searchParams.get("code_challenge_method")).toBe("S256");

    await page.route(redirectUrl + "?**", (route) =>
      route.fulfill({ body: "Connected" }),
    );
    await page.goto(authorize.href);
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(testPassword);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Authorize workspace access" }),
    ).toBeVisible();
    await page.getByRole("combobox").click();
    await page.getByRole("option", { name: /MCP workspace/ }).click();
    await page.getByRole("button", { name: "Allow", exact: true }).click();
    await page.waitForURL(redirectUrl + "?**");
    const params = new URL(page.url()).searchParams;
    expect(params.get("state")).toBe(state);
    await transport.finishAuth(params);
  } finally {
    await unauthenticated.close();
  }

  const client = new Client(app);
  try {
    await client.connect(createTransport());
    const { tools } = await client.listTools();
    const names = tools.map((tool) => tool.name);
    expect(names).toContain("list_issues");
    expect(names).not.toContain("list_issue_statuses");
    expect(names).not.toContain("create_issue");
    const result = await client.callTool({
      name: "list_issues",
      arguments: {},
    });
    expect(result.isError).toBeFalsy();
    const content = JSON.stringify(result.content);
    expect(content).toContain(issueId);
    expect(content).not.toContain(otherIssueId);
  } finally {
    await client.close();
  }
});

function createMcpSession(
  endpoint: URL,
  issuerOrigin: string,
  clientMetadataUrl: string,
  redirectUrl: string,
) {
  const state = randomUUID();
  let clientInfo: StoredOAuthClientInformation | undefined;
  let tokens: StoredOAuthTokens | undefined;
  let discovery: OAuthDiscoveryState | undefined;
  let verifier = "";
  let authorize: URL | undefined;
  const authProvider: OAuthClientProvider = {
    clientMetadataUrl,
    redirectUrl,
    clientMetadata: {
      redirect_uris: [redirectUrl],
      token_endpoint_auth_method: "none",
    },
    state: () => state,
    clientInformation: () => clientInfo,
    saveClientInformation(value) {
      clientInfo = value;
    },
    tokens: () => tokens,
    saveTokens(value) {
      tokens = value;
    },
    discoveryState: () => discovery,
    saveDiscoveryState(value) {
      discovery = value;
    },
    codeVerifier: () => verifier,
    saveCodeVerifier(value) {
      verifier = value;
    },
    redirectToAuthorization(url) {
      authorize = url;
    },
  };

  const createTransport = () =>
    new StreamableHTTPClientTransport(endpoint, {
      authProvider,
      async fetch(input, init) {
        const url = new URL(
          input instanceof Request ? input.url : String(input),
        );
        expect([endpoint.origin, issuerOrigin]).toContain(url.origin);
        expect(url.pathname).not.toMatch(/\/register$/);
        const response = await fetch(input, init);
        if (url.pathname === endpoint.pathname && !tokens) {
          expect(response.status).toBe(401);
        }
        return response;
      },
    });

  function getAuthorizationUrl() {
    const metadata = discovery?.authorizationServerMetadata;
    expect(metadata?.client_id_metadata_document_supported).toBe(true);
    expect(metadata?.registration_endpoint).toBeUndefined();
    if (!authorize) throw new Error("MCP client did not start authorization");
    return authorize;
  }

  return { createTransport, getAuthorizationUrl, state };
}
