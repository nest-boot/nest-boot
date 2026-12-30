import { createHash, randomBytes } from "node:crypto";

import { expect, test } from "@playwright/test";

import permissions from "../../../locales/en/permission.json" with { type: "json" };
import { registerUserByApi, testPassword } from "./utils/auth";
import { uniqueSeed } from "./utils/unique";
import { createWorkspaceByApi } from "./utils/workspace";
import type { APIRequestContext, Page } from "@playwright/test";

const callback = "http://127.0.0.1:9876/callback";
const read = "issue:read";
const all = read + " issue:write offline_access";

async function prepareConsent(page: Page, request: APIRequestContext) {
  const challenge = await request.post("/mcp");
  expect(challenge.status()).toBe(401);
  const metadataUrl = new URL(
    "/.well-known/oauth-protected-resource/mcp",
    challenge.url(),
  );
  expect(challenge.headers()["www-authenticate"]).toContain(
    `resource_metadata="${metadataUrl.href}"`,
  );
  const metadata = await request.get(metadataUrl.href);
  const { resource } = await metadata.json();
  expect(resource).toBe(new URL("/mcp", metadata.url()).href);
  const email = uniqueSeed("oauth") + "@example.com";
  await registerUserByApi(page.request, { name: "OAuth user", email });
  const workspace = await createWorkspaceByApi(page, "Example workspace");
  const verifier = randomBytes(48).toString("base64url");
  const allow = page.getByRole("button", { name: "Allow", exact: true });
  async function signIn(params: Record<string, string>) {
    const query = new URLSearchParams({
      ...params,
      client_id: "e2e-client",
      redirect_uri: callback,
      resource,
      state: "state+value",
      response_type: "code",
      code_challenge_method: "S256",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    });
    await page.route(callback + "**", (route) =>
      route.fulfill({ body: "Connected" }),
    );
    await page.goto("/api/auth/oauth2/authorize?" + query);
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(testPassword);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();

    await expect(allow).toBeDisabled();
    await page.getByRole("combobox").click();
    await page.getByRole("option", { name: /Example workspace/ }).click();
  }
  async function approve() {
    const submission = page.waitForRequest("**/api/auth/oauth2/consent");
    await allow.click();
    const sent = await submission;
    expect(sent.headers()["x-workspace"]).toBe(workspace.id);
    await expect(page).toHaveURL((url) => url.href.startsWith(callback + "?"));
    const returned = new URL(page.url()).searchParams;
    expect(returned.get("state")).toBe("state+value");
    const token = await request.post("/api/auth/oauth2/token", {
      form: {
        grant_type: "authorization_code",
        client_id: "e2e-client",
        redirect_uri: callback,
        resource,
        code: returned.get("code") ?? "",
        code_verifier: verifier,
      },
    });
    await expect(token).toBeOK();
    return token.json();
  }
  return { signIn, approve, allow };
}

test("login preselects the requested scopes and requires more than offline access", async ({
  page,
  request,
}) => {
  const { signIn, approve, allow } = await prepareConsent(page, request);
  await page.context().clearCookies();
  const scope = read + " offline_access";
  await signIn({ scope });
  await expect(page.getByRole("checkbox")).toHaveCount(2);
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(2);
  const view = page.getByRole("checkbox", {
    name: permissions.issue__read.description,
    exact: true,
  });
  await view.uncheck();
  await expect(allow).toBeDisabled();
  await view.check();
  const grant = await approve();
  expect(grant.scope).toBe(scope);
  expect(grant.refresh_token).toBeTruthy();
});

test("prompt=login grants only the scopes selected after reauthentication", async ({
  page,
  request,
}) => {
  const { signIn, approve } = await prepareConsent(page, request);
  await signIn({ scope: all, prompt: "login consent" });
  await page
    .getByRole("checkbox", {
      name: permissions.issue__write.description,
      exact: true,
    })
    .uncheck();
  await page.getByRole("checkbox", { name: /offline/ }).uncheck();
  const grant = await approve();
  expect(grant.scope).toBe(read);
  expect(grant.refresh_token).toBeUndefined();
});

test("max_age=0 requires a new sign-in before consent", async ({
  page,
  request,
}) => {
  const { signIn, approve } = await prepareConsent(page, request);
  await signIn({ scope: all, max_age: "0" });
  const grant = await approve();
  expect(grant.scope).toBe(all);
  expect(grant.refresh_token).toBeTruthy();
});

for (const resource of ["issue", "project"] as const) {
  test(`allows ${resource} access without granting access to previous descriptions`, async ({
    page,
    request,
  }) => {
    const { signIn, approve } = await prepareConsent(page, request);
    await page.context().clearCookies();
    await signIn({ scope: `${resource}:read ${resource}-history:read` });
    await page
      .getByRole("checkbox", {
        name: permissions[`${resource}_history__read`].description,
        exact: true,
      })
      .uncheck();
    const grant = await approve();
    expect(grant.scope).toBe(`${resource}:read`);
  });
}
