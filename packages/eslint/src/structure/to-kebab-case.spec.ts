import { toKebabCase } from "./to-kebab-case.js";

describe("toKebabCase", () => {
  it.each([
    ["createTestingS3Server", "create-testing-s3-server"],
    ["TestingS3Server", "testing-s3-server"],
    ["FileS3Options", "file-s3-options"],
    ["S3Client", "s3-client"],
    ["parseS3URL", "parse-s3-url"],
    ["S3URLParser", "s3-url-parser"],
    ["expandIpv6Groups", "expand-ipv6-groups"],
    ["expandIPv6Groups", "expand-ipv6-groups"],
    ["isDisallowedIpv4", "is-disallowed-ipv4"],
    ["generateUUIDv7", "generate-uuidv7"],
    ["I18nCoreModule", "i18n-core-module"],
    ["resolveI18nOptions", "resolve-i18n-options"],
    ["InjectI18n", "inject-i18n"],
    ["GraphQLResolver", "graphql-resolver"],
    ["GraphQLRateLimitModule", "graphql-rate-limit-module"],
    ["OAuthService", "oauth-service"],
    ["OAuth2Controller", "oauth2-controller"],
    ["encodeBase64Url", "encode-base64-url"],
    ["HTML5Parser", "html5-parser"],
    ["JWKEntity", "jwk-entity"],
    ["_snake_case_name_", "snake-case-name"],
  ])("converts %s to %s", (input, expected) => {
    expect(toKebabCase(input)).toBe(expected);
  });
});
