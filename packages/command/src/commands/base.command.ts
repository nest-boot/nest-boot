import { Command } from "clipanion";

import type { CommandContext } from "../interfaces/command-context.interface.js";

/** A command with inferred Option property types and an async execute method. */
export abstract class BaseCommand extends Command {
  /** Clipanion streams, the running Nest application and its shutdown state. */
  declare context: CommandContext;
}
