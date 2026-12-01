import type SMTPTransport from "nodemailer/lib/smtp-transport/index.js";

import type { MailerModuleOptions } from "../types/mailer-module-options.type.js";
import { parseBoolean } from "./parse-boolean.util.js";
import { parsePort } from "./parse-port.util.js";

/**
 * Loads SMTP environment configuration with explicit options taking precedence.
 * @param options - Configuration for this operation.
 * @returns Mailer options derived from environment variables.
 */
export function loadMailerOptionsFromEnv(
  options?: MailerModuleOptions,
): MailerModuleOptions {
  if (options) {
    return options;
  }

  const url = process.env.SMTP_URL?.trim();
  if (url) {
    return { url };
  }

  const environmentOptions: SMTPTransport.Options = {};
  const host = process.env.SMTP_HOST;
  const port = parsePort(process.env.SMTP_PORT);
  const secure = parseBoolean(process.env.SMTP_SECURE, "SMTP_SECURE");
  const username = process.env.SMTP_USERNAME;
  const password = process.env.SMTP_PASSWORD;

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
  return environmentOptions;
}
