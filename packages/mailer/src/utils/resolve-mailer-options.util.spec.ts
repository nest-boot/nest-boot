import { createConfigStub } from "../../../config/test/fixtures/create-config-stub.mjs";
import { resolveMailerOptions } from "./resolve-mailer-options.util.js";

describe("resolveMailerOptions", () => {
  it("returns explicit options or trimmed SMTP_URL ahead of individual config values", () => {
    const config = createConfigStub({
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
    expect(resolveMailerOptions(undefined, createConfigStub())).toEqual({});

    expect(
      resolveMailerOptions(
        undefined,
        createConfigStub({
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
        createConfigStub({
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
      resolveMailerOptions(undefined, createConfigStub({ SMTP_PORT: "70000" })),
    ).toThrow("SMTP_PORT must be an integer between 1 and 65535");

    expect(() =>
      resolveMailerOptions(undefined, createConfigStub({ SMTP_SECURE: "yes" })),
    ).toThrow("SMTP_SECURE must be either true or false");
  });
});
