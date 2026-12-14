import { createConfigStub } from "../../../../config/test/fixtures/create-config-stub.mjs";
import { hasSocialProviderCredentialEnvConfig } from "./has-social-provider-credential-env-config.util.js";

describe("hasSocialProviderCredentialEnvConfig", () => {
  it("should return false when only disable signup config is set", () => {
    expect(
      hasSocialProviderCredentialEnvConfig(
        createConfigStub({ AUTH_GOOGLE_DISABLE_SIGN_UP: "true" }),
        "google",
      ),
    ).toBe(false);
  });

  it("should return false when only enabled config is set", () => {
    expect(
      hasSocialProviderCredentialEnvConfig(
        createConfigStub({ AUTH_GOOGLE_ENABLED: "true" }),
        "google",
      ),
    ).toBe(false);
  });

  it.each([
    ["github", "AUTH_GITHUB_CLIENT_ID"],
    ["github", "AUTH_GITHUB_CLIENT_SECRET"],
    ["google", "AUTH_GOOGLE_CLIENT_ID"],
    ["google", "AUTH_GOOGLE_CLIENT_SECRET"],
  ] as const)(
    "should return true when %s credential %s is configured",
    (provider, name) => {
      expect(
        hasSocialProviderCredentialEnvConfig(
          createConfigStub({ [name]: "" }),
          provider,
        ),
      ).toBe(true);
    },
  );
});
