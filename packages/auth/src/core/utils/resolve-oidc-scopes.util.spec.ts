import { createConfigStub } from "../../../../config/test/fixtures/create-config-stub.mjs";
import { resolveOidcScopes } from "./resolve-oidc-scopes.util.js";

describe("resolveOidcScopes", () => {
  it("should return default scopes when AUTH_OIDC_SCOPES is unset", () => {
    expect(resolveOidcScopes(createConfigStub())).toEqual([
      "openid",
      "profile",
      "email",
    ]);
  });

  it("should trim comma-separated scopes and drop blanks", () => {
    expect(
      resolveOidcScopes(
        createConfigStub({ AUTH_OIDC_SCOPES: "openid, profile, email," }),
      ),
    ).toEqual(["openid", "profile", "email"]);
  });
});
