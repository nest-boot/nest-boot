import { createConfigStub } from "../../../../config/test/fixtures/create-config-stub.mjs";
import { resolveRequiredSocialProviderEnv } from "./resolve-required-social-provider-env.util.js";

describe("resolveRequiredSocialProviderEnv", () => {
  it("should return the configured value", () => {
    expect(
      resolveRequiredSocialProviderEnv(
        createConfigStub({ AUTH_GOOGLE_CLIENT_ID: "google-client-id" }),
        "google",
        "clientId",
      ),
    ).toBe("google-client-id");
  });

  it.each([undefined, ""])("should reject missing values", (value) => {
    const configService = createConfigStub(
      value === undefined ? {} : { AUTH_GITHUB_CLIENT_SECRET: value },
    );

    expect(() =>
      resolveRequiredSocialProviderEnv(configService, "github", "clientSecret"),
    ).toThrow("AUTH_GITHUB_CLIENT_SECRET");
  });
});
