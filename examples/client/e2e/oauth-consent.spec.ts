import { expect, test } from "@playwright/test";

import { registerUserByApi, testPassword } from "./utils/auth";
import { uniqueSeed } from "./utils/unique";
import { createWorkspaceByApi } from "./utils/workspace";

for (const flow of ["login", "reauthentication"]) {
  test(`keeps signed OAuth parameters across ${flow} and delegates only selected access`, async ({
    page,
  }) => {
    const email = uniqueSeed("oauth") + "@example.com";
    await registerUserByApi(page.request, { name: "OAuth user", email });
    const workspace = await createWorkspaceByApi(page, "Example workspace");
    if (flow === "login") await page.context().clearCookies();

    const callback = "http://127.0.0.1:9876/callback";
    const query = new URLSearchParams({
      client_id: "https://client.example.org/client.json",
      redirect_uri: callback,
      scope: "project-management:read project-management:write offline_access",
      state: "state+value",
    });
    if (flow === "reauthentication") {
      query.set("prompt", "login consent");
      query.set("ba_iat", String(Date.now()));
    }
    query.append("ba_param", "state");
    query.append("ba_param", "scope");
    query.append("sig", "signature+/=");
    await page.route("**/api/auth/oauth2/consent", (route) =>
      route.fulfill({
        json: { redirect: true, url: callback + "?code=approved" },
      }),
    );
    await page.route(callback + "**", (route) =>
      route.fulfill({ body: "Connected" }),
    );

    await page.goto("/oauth/consent?" + query.toString());
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(testPassword);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Authorize workspace access" }),
    ).toBeVisible();
    const allow = page.getByRole("button", { name: "Allow", exact: true });
    await expect(allow).toBeDisabled();
    await page.getByRole("combobox").click();
    await page.getByRole("option", { name: /Example workspace/ }).click();
    const submission = page.waitForRequest("**/api/auth/oauth2/consent");
    await allow.click();
    const sent = await submission;
    expect(sent.headers()["x-workspace"]).toBe(workspace.id);
    expect(sent.postDataJSON()).toEqual({
      oauth_query: query.toString(),
      scope: "project-management:read",
      accept: true,
    });
    await expect(page).toHaveURL(callback + "?code=approved");
  });
}
