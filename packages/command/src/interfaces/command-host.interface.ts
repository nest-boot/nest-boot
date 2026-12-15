import type { INestApplicationContext } from "@nestjs/common";

/** Nest application lifetime managed by CommandFactory. */
export interface CommandHost {
  /** Application that owns the command and its injected providers. */
  readonly app: INestApplicationContext;
  /** Signal to pass to Nest shutdown hooks after command middleware unwinds. */
  shutdownSignal?: NodeJS.Signals;
}
