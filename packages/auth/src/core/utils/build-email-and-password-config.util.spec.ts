import type { HashService } from "@nest-boot/hash";
import type { Mailer } from "@nest-boot/mailer";

import { buildEmailAndPasswordConfig } from "./build-email-and-password-config.util.js";

const sendMail = vi.fn().mockResolvedValue(undefined);
const mailer = { sendMail } as unknown as Mailer;
const hash = vi.fn();
const verify = vi.fn();
const hashService = { hash, verify } as unknown as HashService;

describe("buildEmailAndPasswordConfig", () => {
  beforeEach(() => {
    sendMail.mockClear();
    hash.mockReset();
    verify.mockReset();
  });

  it("sends password reset emails through the configured mailer by default", async () => {
    const config = buildEmailAndPasswordConfig(mailer, hashService);
    const reset = {
      token: "reset-token",
      url: "https://app.example.com/api/auth/reset-password/reset-token",
      user: {
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        email: "user@example.com",
        emailVerified: true,
        id: "user-1",
        image: null,
        name: "Example User",
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      },
    };

    await config.sendResetPassword?.(reset, undefined);

    expect(sendMail).toHaveBeenCalledOnce();
    expect(sendMail).toHaveBeenCalledWith({
      subject: "Reset your password",
      text: `Click the link to reset your password: ${reset.url}`,
      to: "user@example.com",
    });
  });

  it("preserves an explicitly configured password reset sender", async () => {
    const sendResetPassword = vi.fn().mockResolvedValue(undefined);
    const config = buildEmailAndPasswordConfig(mailer, hashService, {
      enabled: true,
      sendResetPassword,
    });
    const reset = {
      token: "reset-token",
      url: "https://app.example.com/reset-password",
      user: {
        createdAt: new Date(),
        email: "user@example.com",
        emailVerified: true,
        id: "user-1",
        name: "Example User",
        updatedAt: new Date(),
      },
    };

    await config.sendResetPassword?.(reset, undefined);

    expect(sendResetPassword).toHaveBeenCalledWith(reset, undefined);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("hashes and verifies passwords through the injected hash service", async () => {
    hash.mockResolvedValue("argon2-hash");
    verify.mockResolvedValue(true);
    const password = buildEmailAndPasswordConfig(mailer, hashService).password;

    await expect(password?.hash?.("plain-password")).resolves.toBe(
      "argon2-hash",
    );
    await expect(
      password?.verify?.({
        hash: "argon2-hash",
        password: "plain-password",
      }),
    ).resolves.toBe(true);

    expect(hash).toHaveBeenCalledWith("plain-password");
    expect(verify).toHaveBeenCalledWith("argon2-hash", "plain-password");
  });

  it("preserves explicitly configured or partial password functions", async () => {
    const explicitPassword = {
      hash: vi.fn(),
      verify: vi.fn(),
    };
    expect(
      buildEmailAndPasswordConfig(mailer, hashService, {
        password: explicitPassword,
      }).password,
    ).toEqual(explicitPassword);

    const customHash = vi.fn().mockResolvedValue("custom-hash");
    verify.mockResolvedValue(true);
    const hashOnly = buildEmailAndPasswordConfig(mailer, hashService, {
      password: { hash: customHash },
    }).password;
    await expect(hashOnly?.hash?.("plain-password")).resolves.toBe(
      "custom-hash",
    );
    await expect(
      hashOnly?.verify?.({ hash: "stored-hash", password: "plain-password" }),
    ).resolves.toBe(true);

    const customVerify = vi.fn().mockResolvedValue(true);
    hash.mockResolvedValue("default-hash");
    const verifyOnly = buildEmailAndPasswordConfig(mailer, hashService, {
      password: { verify: customVerify },
    }).password;
    await expect(verifyOnly?.hash?.("plain-password")).resolves.toBe(
      "default-hash",
    );
    await expect(
      verifyOnly?.verify?.({ hash: "stored-hash", password: "plain-password" }),
    ).resolves.toBe(true);
  });
});
