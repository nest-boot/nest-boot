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
    expect(oauthProvider?.resource).toBe("https://app.example");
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
      expect(oauthProvider?.resource).toBe("https://example.com");
      expect(oauthProvider?.consentPage).toBe(
        "https://example.com/oauth/consent",
      );
    },
  );

  it("preserves explicit endpoints", () => {
    const provider = {
      ...options.oauthProvider,
      resource: "https://resource.example/mcp",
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
});
