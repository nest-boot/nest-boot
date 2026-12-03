import { ConfigModule, ConfigService } from "@nest-boot/config";
import {
  Inject,
  Module,
  type OnApplicationShutdown,
  type Provider,
} from "@nestjs/common";
import { createTransport } from "nodemailer";
import Mailer from "nodemailer/lib/mailer/index.js";

import { MailerHealthIndicator } from "./mailer.health-indicator.js";
import { MODULE_OPTIONS_TOKEN } from "./mailer.module-definition.js";
import type { MailerModuleOptions } from "./types/mailer-module-options.type.js";
import { loadMailerDefaultsFromEnv } from "./utils/load-mailer-defaults-from-env.util.js";
import { loadMailerOptionsFromEnv } from "./utils/load-mailer-options-from-env.util.js";

const mailerProvider: Provider<Mailer> = {
  provide: Mailer,
  inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }, ConfigService],
  useFactory: (options?: MailerModuleOptions) =>
    createTransport(
      loadMailerOptionsFromEnv(options),
      loadMailerDefaultsFromEnv(),
    ),
};

/** Internal singleton core module owning the Nodemailer transport and shutdown lifecycle. */
@Module({
  imports: [ConfigModule],
  providers: [mailerProvider, MailerHealthIndicator],
  exports: [mailerProvider, MailerHealthIndicator],
})
export class MailerCoreModule implements OnApplicationShutdown {
  /**
   * Creates the core module that owns the configured mail transport.
   * @param mailer - Nodemailer transport provided by this module.
   */
  constructor(@Inject(Mailer) private readonly mailer: Mailer) {}

  /** Closes the transport and releases pooled SMTP connections on shutdown. */
  onApplicationShutdown(): void {
    this.mailer.close();
  }
}
