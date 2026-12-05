import { loadMailerOptionsFromEnv } from "./load-mailer-options-from-env.util.js";

describe("loadMailerOptionsFromEnv", () => {
  beforeEach(() => {
    vi.stubEnv("SMTP_URL", undefined);
    vi.stubEnv("SMTP_HOST", undefined);
    vi.stubEnv("SMTP_PORT", undefined);
    vi.stubEnv("SMTP_SECURE", undefined);
    vi.stubEnv("SMTP_USERNAME", undefined);
    vi.stubEnv("SMTP_PASSWORD", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns explicit options or trimmed SMTP_URL ahead of individual env vars", () => {
    vi.stubEnv("SMTP_URL", "  smtp://smtp.example.com:587  ");
    vi.stubEnv("SMTP_HOST", "ignored.example.com");

    const explicit = { host: "explicit.example.com", port: 2525 };
    expect(loadMailerOptionsFromEnv(explicit)).toBe(explicit);
    expect(loadMailerOptionsFromEnv()).toEqual({
      url: "smtp://smtp.example.com:587",
    });
  });

  it("parses discrete SMTP host, port, secure, and partial or full auth env vars", () => {
    expect(loadMailerOptionsFromEnv()).toEqual({});

    vi.stubEnv("SMTP_HOST", "smtp.example.com");
    vi.stubEnv("SMTP_PORT", "587");
    vi.stubEnv("SMTP_SECURE", " FALSE ");
    vi.stubEnv("SMTP_USERNAME", "user-only");
    expect(loadMailerOptionsFromEnv()).toEqual({
      auth: { pass: "", user: "user-only" },
      host: "smtp.example.com",
      port: 587,
      secure: false,
    });

    vi.stubEnv("SMTP_SECURE", "true");
    vi.stubEnv("SMTP_USERNAME", undefined);
    vi.stubEnv("SMTP_PASSWORD", "pass-only");
    expect(loadMailerOptionsFromEnv()).toEqual({
      auth: { pass: "pass-only", user: "" },
      host: "smtp.example.com",
      port: 587,
      secure: true,
    });
  });

  it("rejects invalid SMTP_PORT and SMTP_SECURE values", () => {
    vi.stubEnv("SMTP_PORT", "70000");
    expect(() => loadMailerOptionsFromEnv()).toThrow(
      "SMTP_PORT must be an integer between 1 and 65535",
    );

    vi.stubEnv("SMTP_PORT", undefined);
    vi.stubEnv("SMTP_SECURE", "yes");
    expect(() => loadMailerOptionsFromEnv()).toThrow(
      "SMTP_SECURE must be either true or false",
    );
  });
});
