import { ConfigModule, ConfigService } from "@nest-boot/config";
import {
  Inject,
  Module,
  type OnApplicationShutdown,
  type Provider,
} from "@nestjs/common";
import { createTransport, type MailDefaults } from "nodemailer";
import Mailer from "nodemailer/lib/mailer/index.js";

import { MODULE_OPTIONS_TOKEN } from "./mailer.constants.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./mailer.module-definition.js";
import type { MailerModuleOptions } from "./types/mailer-module-options.type.js";
import { resolveMailerDefaults } from "./utils/resolve-mailer-defaults.util.js";
import { resolveMailerOptions } from "./utils/resolve-mailer-options.util.js";

interface MailerTransportConfig {
  defaults?: MailDefaults;
  transport: MailerModuleOptions;
}

const mailerOptionsProvider: Provider<MailerTransportConfig> = {
  provide: MODULE_OPTIONS_TOKEN,
  inject: [{ token: BASE_MODULE_OPTIONS_TOKEN, optional: true }, ConfigService],
  useFactory: (
    options: MailerModuleOptions | undefined,
    configService: ConfigService,
  ): MailerTransportConfig => ({
    transport: resolveMailerOptions(options, configService),
    defaults: resolveMailerDefaults(configService),
  }),
};

const mailerProvider: Provider<Mailer> = {
  provide: Mailer,
  inject: [MODULE_OPTIONS_TOKEN],
  useFactory: (options: MailerTransportConfig) =>
    createTransport(options.transport, options.defaults),
};

/** Internal singleton core module owning the Nodemailer transport and shutdown lifecycle. */
@Module({
  imports: [ConfigModule],
  providers: [mailerOptionsProvider, mailerProvider],
  exports: [mailerProvider],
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
