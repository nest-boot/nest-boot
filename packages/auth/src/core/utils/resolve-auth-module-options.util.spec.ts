import { createConfigStub } from "../../../../config/test/fixtures/create-config-stub.mjs";
import { resolveAuthModuleOptions } from "./resolve-auth-module-options.util.js";

describe("workspace OAuth URL defaults", () => {
  const options = {
    features: { workspace: true, oauthProvider: true },
    oauthProvider: { allowedPermissions: ["workspace:read"] },
  };

  it("uses APP_URL for the resource and consent page even with a separate issuer", () => {
    const { oauthProvider } = resolveAuthModuleOptions(
      options,
      createConfigStub({
        AUTH_URL: "https://api.example/v2/auth",
        APP_URL: "https://app.example",
      }),
    );
    expect(oauthProvider?.resources).toEqual([
      { identifier: "https://app.example" },
    ]);
    expect(oauthProvider?.consentPage).toBe(
      "https://app.example/oauth/consent",
    );
  });

  it.each(["AUTH_URL", "APP_URL"])(
    "uses %s alone and removes the trailing slash",
    (key) => {
      const { oauthProvider } = resolveAuthModuleOptions(
        options,
        createConfigStub({ [key]: "https://example.com/" }),
      );
      expect(oauthProvider?.resources).toEqual([
        { identifier: "https://example.com" },
      ]);
      expect(oauthProvider?.consentPage).toBe(
        "https://example.com/oauth/consent",
      );
    },
  );

  it("preserves explicit endpoints", () => {
    const provider = {
      ...options.oauthProvider,
      resources: [{ identifier: "https://resource.example/mcp" }],
      consentPage: "https://client.example/consent",
    };
    const resolved = resolveAuthModuleOptions(
      { ...options, oauthProvider: provider },
      createConfigStub({
        AUTH_URL: "https://api.example",
        APP_URL: "https://app.example",
      }),
    );
    expect(resolved.oauthProvider).toEqual(provider);
  });

  it("adds feature resources to explicit string registrations", () => {
    const config = createConfigStub({ APP_URL: "https://app.example" });
    const mcp = {
      identifier: "https://app.example/api/mcp",
      accessTokenTtl: 300,
    };
    const resolved = resolveAuthModuleOptions(
      {
        ...options,
        oauthProvider: {
          ...options.oauthProvider,
          resources: ["https://app.example/v1"],
        },
      },
      config,
      [mcp],
    );
    expect(resolved.oauthProvider?.resources).toEqual([
      { identifier: "https://app.example/v1" },
      mcp,
    ]);
  });

  it.each([
    [{ identifier: "https://app.example" }, "Duplicate OAuth resource path"],
    [
      {
        identifier: "https://app.example/mcp",
        allowedScopes: ["workspace:update"],
      },
      "outside OAuth scopes",
    ],
    [
      { identifier: "https://app.example/mcp", refreshTokenTtl: 0 },
      "positive integer",
    ],
  ])("rejects an invalid resource policy %o", (policy, message) => {
    const config = createConfigStub({ APP_URL: "https://app.example" });
    expect(() => resolveAuthModuleOptions(options, config, [policy])).toThrow(
      message,
    );
  });
});
