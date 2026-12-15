import { type BaseContext, Command } from "clipanion";

import type { CommandHost } from "../interfaces/command-host.interface.js";

/** A command with inferred Option property types and an async execute method. */
export abstract class BaseCommand extends Command {
  /** Clipanion streams and the Nest host shared by commands in this invocation. */
  declare context: BaseContext & { readonly host: CommandHost };
}
