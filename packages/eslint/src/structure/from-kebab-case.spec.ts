import { fromKebabCase } from "./from-kebab-case.js";
import { toKebabCase } from "./to-kebab-case.js";

describe("fromKebabCase", () => {
  it("defaults to camelCase when pascal is omitted", () => {
    expect(fromKebabCase("create-oauth-token")).toBe("createOAuthToken");
  });

  it.each([
    ["format-key", false, "formatKey"],
    ["resolve-i18n-options", false, "resolveI18nOptions"],
    ["create-oauth-token", false, "createOAuthToken"],
    ["create-oauth2-token", false, "createOAuth2Token"],
    ["to-graphql-error", false, "toGraphQLError"],
    ["oauth-client", false, "oauthClient"],
    ["oauth", true, "OAuth"],
    ["oauth2", true, "OAuth2"],
    ["graphql-connection", true, "GraphQLConnection"],
    ["s3-storage", true, "S3Storage"],
  ])(
    "converts %s (pascal=%s) to %s and round-trips",
    (stem, pascal, expected) => {
      const identifier = fromKebabCase(stem, pascal);
      expect(identifier).toBe(expected);
      expect(toKebabCase(identifier)).toBe(stem);
    },
  );
});
