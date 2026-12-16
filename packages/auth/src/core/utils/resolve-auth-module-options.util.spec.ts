import { createConfigStub } from "../../../../config/test/fixtures/create-config-stub.mjs";
import { resolveAuthModuleOptions } from "./resolve-auth-module-options.util.js";

describe("workspace OAuth URL defaults", () => {
  const options = {
    features: { workspace: true, oauthProvider: true },
    oauthProvider: { allowedPermissions: ["workspace:read"] },
  };

  it("uses APP_URL for consent without registering it as a resource", () => {
    const { oauthProvider } = resolveAuthModuleOptions(
      options,
      createConfigStub({
        AUTH_URL: "https://api.example/v2/auth",
        APP_URL: "https://app.example",
      }),
    );
    expect(oauthProvider?.resources).toEqual([]);
    expect(oauthProvider?.consentPage).toBe(
      "https://app.example/oauth/consent",
    );
  });

  it.each(["AUTH_URL", "APP_URL"])(
    "uses %s for consent without inferring an audience",
    (key) => {
      const { oauthProvider } = resolveAuthModuleOptions(
        options,
        createConfigStub({ [key]: "https://example.com/" }),
      );
      expect(oauthProvider?.resources).toEqual([]);
      expect(oauthProvider?.consentPage).toBe(
        "https://example.com/oauth/consent",
      );
    },
  );

  it("accepts an empty list with an explicit consent page", () => {
    const provider = {
      ...options.oauthProvider,
      resources: [],
      consentPage: "https://client.example/consent",
    };
    const resolved = resolveAuthModuleOptions(
      { ...options, oauthProvider: provider },
      createConfigStub({}),
    );
    expect(resolved.oauthProvider).toEqual(provider);
  });

  it("registers only the feature endpoint when the root has no resources", () => {
    const resolved = resolveAuthModuleOptions(
      options,
      createConfigStub({ APP_URL: "https://app.example" }),
      ["/mcp"],
    );
    expect(resolved.oauthProvider?.resources).toEqual([
      { identifier: "https://app.example/mcp" },
    ]);
  });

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

  it("rejects duplicate resource paths across root and feature registrations", () => {
    const config = createConfigStub({ APP_URL: "https://app.example" });
    expect(() =>
      resolveAuthModuleOptions(
        {
          ...options,
          oauthProvider: {
            ...options.oauthProvider,
            resources: ["https://app.example/mcp"],
          },
        },
        config,
        ["/mcp"],
      ),
    ).toThrow("Duplicate OAuth resource path");
  });

  it.each([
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
