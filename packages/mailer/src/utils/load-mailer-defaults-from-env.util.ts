import type { MailDefaults } from "nodemailer";

/**
 * Loads the default sender independently from SMTP connection options.
 * @returns Default sender options, or undefined when no sender is configured.
 */
export function loadMailerDefaultsFromEnv(): MailDefaults | undefined {
  const from = process.env.SMTP_FROM?.trim();
  return from ? { from } : undefined;
}
