import type { ConfigService } from "@nest-boot/config";
import type SMTPTransport from "nodemailer/lib/smtp-transport/index.js";

import type { MailerModuleOptions } from "../types/mailer-module-options.type.js";
import { parseBoolean } from "./parse-boolean.util.js";
import { parsePort } from "./parse-port.util.js";

/**
 * Resolves SMTP configuration from `ConfigService` with explicit options taking precedence.
 * @param options - Explicit mailer module options, if provided.
 * @param configService - Nest Boot ConfigService instance.
 * @returns Mailer options derived from explicit options or `ConfigService`.
 */
export function resolveMailerOptions(
  options: MailerModuleOptions | undefined,
  configService: ConfigService,
): MailerModuleOptions {
  if (options && Object.keys(options).length > 0) {
    return options;
  }

  const url = configService.get("SMTP_URL")?.trim();
  if (url) {
    return { url };
  }

  const environmentOptions: SMTPTransport.Options = {};
  const host = configService.get("SMTP_HOST");
  const port = parsePort(configService.get("SMTP_PORT"));
  const secure = parseBoolean(configService.get("SMTP_SECURE"), "SMTP_SECURE");
  const username = configService.get("SMTP_USERNAME");
  const password = configService.get("SMTP_PASSWORD");

  if (host) {
    environmentOptions.host = host;
  }
  if (port !== undefined) {
    environmentOptions.port = port;
  }
  if (secure !== undefined) {
    environmentOptions.secure = secure;
  }
  if (username || password) {
    environmentOptions.auth = {
      pass: password ?? "",
      user: username ?? "",
    };
  }
  if (configService.isTesting && Object.keys(environmentOptions).length === 0) {
    return { jsonTransport: true };
  }
  return environmentOptions;
}
