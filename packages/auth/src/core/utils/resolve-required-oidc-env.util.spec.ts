import { createConfigStub } from "../../../../config/test/fixtures/create-config-stub.mjs";
import { resolveRequiredOidcEnv } from "./resolve-required-oidc-env.util.js";

describe("resolveRequiredOidcEnv", () => {
  it("should return the configured value", () => {
    expect(
      resolveRequiredOidcEnv(
        createConfigStub({ AUTH_OIDC_CLIENT_ID: "client-id" }),
        "AUTH_OIDC_CLIENT_ID",
      ),
    ).toBe("client-id");
  });

  it.each([undefined, ""])("should reject missing values", (value) => {
    const configService = createConfigStub(
      value === undefined ? {} : { AUTH_OIDC_CLIENT_ID: value },
    );

    expect(() =>
      resolveRequiredOidcEnv(configService, "AUTH_OIDC_CLIENT_ID"),
    ).toThrow("AUTH_OIDC_CLIENT_ID");
  });
});
