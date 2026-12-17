import { Module } from "@nestjs/common";

import { ReplCommand } from "./commands/repl.command.js";

/** Registers the interactive REPL in the CLI application. */
@Module({ providers: [ReplCommand] })
export class ReplModule {}
