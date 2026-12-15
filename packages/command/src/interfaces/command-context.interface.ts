import type { INestApplicationContext } from "@nestjs/common";
import type { BaseContext } from "clipanion";

/** Clipanion context for a command running in a Nest application. */
export interface CommandContext extends BaseContext {
  /** Application that owns the command and its injected providers. */
  readonly app: INestApplicationContext;
  /** Shared with CommandFactory across Clipanion's shallow context copies. */
  readonly shutdown: {
    /** Signal to pass to Nest shutdown hooks after command middleware finishes. */
    signal?: NodeJS.Signals;
  };
}
