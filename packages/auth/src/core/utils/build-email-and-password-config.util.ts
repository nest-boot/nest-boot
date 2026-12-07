import type { HashService } from "@nest-boot/hash";
import type { Mailer } from "@nest-boot/mailer";
import type { BetterAuthOptions } from "better-auth";

import type { AuthModuleEmailAndPasswordOptions } from "../interfaces/auth-module-email-and-password-options.interface.js";

type EmailAndPasswordConfig = NonNullable<
  BetterAuthOptions["emailAndPassword"]
>;

/**
 * Attaches password hashing and reset-email hooks to already-resolved email and password options.
 * @param mailer - Mailer used to deliver authentication emails.
 * @param hashService - Service for hashing and verifying passwords.
 * @param options - Resolved email and password options.
 * @returns Complete Better Auth email and password configuration.
 */
export function buildEmailAndPasswordConfig(
  mailer: Mailer,
  hashService: HashService,
  options?: AuthModuleEmailAndPasswordOptions,
): EmailAndPasswordConfig {
  const sendResetPassword: NonNullable<
    EmailAndPasswordConfig["sendResetPassword"]
  > = async ({ user, url }) => {
    await mailer.sendMail({
      to: user.email,
      subject: "Reset your password",
      text: `Click the link to reset your password: ${url}`,
    });
  };
  const password: NonNullable<EmailAndPasswordConfig["password"]> = {
    hash: async (value) => await hashService.hash(value),
    verify: async ({ hash, password: value }) =>
      await hashService.verify(hash, value),
  };

  return {
    ...options,
    enabled: options?.enabled ?? true,
    requireEmailVerification: options?.requireEmailVerification ?? true,
    sendResetPassword: options?.sendResetPassword ?? sendResetPassword,
    password: {
      hash: options?.password?.hash ?? password.hash,
      verify: options?.password?.verify ?? password.verify,
    },
    disableSignUp: options?.disableSignUp === true,
  };
}
