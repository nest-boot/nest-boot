import { ConfigService } from "@nest-boot/config";

import { resolveMailerOptions } from "./resolve-mailer-options.util.js";

/**
 * Creates an isolated ConfigService backed only by the supplied values.
 * @param values - Configuration entries to expose.
 * @returns Isolated ConfigService instance.
 */
function createConfig(values: Record<string, unknown> = {}): ConfigService {
  const configService = new ConfigService(values);
  Reflect.set(configService, "skipProcessEnv", true);
  return configService;
}

describe("resolveMailerOptions", () => {
  it("returns explicit options or trimmed SMTP_URL ahead of individual config values", () => {
    const config = createConfig({
      SMTP_URL: "  smtp://smtp.example.com:587  ",
      SMTP_HOST: "ignored.example.com",
    });

    const explicit = { host: "explicit.example.com", port: 2525 };
    expect(resolveMailerOptions(explicit, config)).toBe(explicit);
    expect(resolveMailerOptions(undefined, config)).toEqual({
      url: "smtp://smtp.example.com:587",
    });
  });

  it("parses discrete SMTP host, port, secure, and partial or full auth values", () => {
    expect(resolveMailerOptions(undefined, createConfig())).toEqual({});

    expect(
      resolveMailerOptions(
        undefined,
        createConfig({
          SMTP_HOST: "smtp.example.com",
          SMTP_PORT: "587",
          SMTP_SECURE: " FALSE ",
          SMTP_USERNAME: "user-only",
        }),
      ),
    ).toEqual({
      auth: { pass: "", user: "user-only" },
      host: "smtp.example.com",
      port: 587,
      secure: false,
    });

    expect(
      resolveMailerOptions(
        undefined,
        createConfig({
          SMTP_HOST: "smtp.example.com",
          SMTP_PORT: "587",
          SMTP_SECURE: "true",
          SMTP_PASSWORD: "pass-only",
        }),
      ),
    ).toEqual({
      auth: { pass: "pass-only", user: "" },
      host: "smtp.example.com",
      port: 587,
      secure: true,
    });
  });

  it("rejects invalid SMTP_PORT and SMTP_SECURE values", () => {
    expect(() =>
      resolveMailerOptions(undefined, createConfig({ SMTP_PORT: "70000" })),
    ).toThrow("SMTP_PORT must be an integer between 1 and 65535");

    expect(() =>
      resolveMailerOptions(undefined, createConfig({ SMTP_SECURE: "yes" })),
    ).toThrow("SMTP_SECURE must be either true or false");
  });
});
