import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./mailer.module-definition.js";
import { MailerCoreModule } from "./mailer-core.module.js";

/**
 * Email sending module powered by Nodemailer.
 *
 * Call `MailerModule.forRoot()` in `AppModule` to configure SMTP from
 * environment variables, or pass explicit Nodemailer transport options to
 * `forRoot` / `forRootAsync`. Closes the transport on shutdown.
 */
@Module({
  imports: [MailerCoreModule],
  exports: [MailerCoreModule],
})
export class MailerModule extends ConfigurableModuleClass {}
