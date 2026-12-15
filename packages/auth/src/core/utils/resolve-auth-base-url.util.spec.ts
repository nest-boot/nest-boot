import { resolveAuthBaseURL } from "./resolve-auth-base-url.util.js";

describe("resolveAuthBaseURL", () => {
  const upstreamURLVariables = [
    "BETTER_AUTH_URL",
    "NEXT_PUBLIC_BETTER_AUTH_URL",
    "PUBLIC_BETTER_AUTH_URL",
    "NUXT_PUBLIC_BETTER_AUTH_URL",
    "NUXT_PUBLIC_AUTH_URL",
    "BASE_URL",
  ] as const;

  beforeEach(() => {
    for (const key of upstreamURLVariables) {
      vi.stubEnv(key, undefined);
    }
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each(upstreamURLVariables)(
    "checks the URL inherited from %s against the mount",
    (key) => {
      vi.stubEnv(key, "https://example.com/");
      expect(resolveAuthBaseURL(undefined, "/api/auth")).toBe(
        "https://example.com",
      );
      vi.stubEnv(key, "https://example.com/old/auth");
      expect(() => resolveAuthBaseURL(undefined, "/api/auth")).toThrow(
        /baseURL.*pathname.*basePath/i,
      );
    },
  );

  it("prefers an explicit URL and normalizes a matching path", () => {
    vi.stubEnv("BETTER_AUTH_URL", "https://example.com/old/auth");
    expect(
      resolveAuthBaseURL("https://example.com/identity/", "/identity"),
    ).toBe("https://example.com/identity");
  });
});
