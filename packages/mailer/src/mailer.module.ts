import { type DynamicModule, Module } from "@nestjs/common";

import {
  ASYNC_OPTIONS_TYPE,
  ConfigurableModuleClass,
} from "./mailer.module-definition.js";
import { MailerCoreModule } from "./mailer-core.module.js";

/**
 * Email sending module powered by Nodemailer.
 *
 * Import the module directly to configure SMTP from environment variables, or
 * use {@link MailerModule.forRoot} and {@link MailerModule.forRootAsync} for
 * explicit Nodemailer transport options.
 * Closes the transport when the Nest application shuts down.
 */
@Module({
  imports: [MailerCoreModule],
  exports: [MailerCoreModule],
})
export class MailerModule extends ConfigurableModuleClass {
  /**
   * Registers the MailerModule asynchronously with factory functions.
   * @param options - Async configuration options
   * @returns Dynamic module configuration
   */
  static override forRootAsync(
    options: typeof ASYNC_OPTIONS_TYPE,
  ): DynamicModule {
    return super.forRootAsync(options);
  }
}
