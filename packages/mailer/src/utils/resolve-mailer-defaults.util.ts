import type { ConfigService } from "@nest-boot/config";
import type { MailDefaults } from "nodemailer";

/**
 * Resolves the default sender independently from SMTP connection options.
 * @param configService - Nest Boot ConfigService instance.
 * @returns Default sender options, or undefined when no sender is configured.
 */
export function resolveMailerDefaults(
  configService: ConfigService,
): MailDefaults | undefined {
  const from = configService.get<string>("SMTP_FROM")?.trim();
  return from ? { from } : undefined;
}
