import { NestFactory } from "@nest-boot/common";
import type { BaseContext, CliOptions } from "clipanion";

/** Programmatic command execution settings. */
export interface CommandFactoryOptions extends Partial<CliOptions> {
  /** Command arguments without the Node executable and script name. */
  args?: string[];
  /** Nest application settings; logger defaults to false. */
  contextOptions?: NonNullable<
    Parameters<typeof NestFactory.createApplicationContext>[1]
  >;
  /** Optional streams and environment overrides for command execution. */
  context?: Partial<BaseContext>;
}
