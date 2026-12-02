import { Command } from "@nest-boot/command";

import { DatabaseCommand } from "./database.command.js";

/** Creates the configured database if it does not exist. */
@Command({
  paths: [["database", "create"]],
  usage: { description: "Create the configured database if needed." },
})
export class DatabaseCreateCommand extends DatabaseCommand {
  async execute(): Promise<void> {
    await this.orm.schema.ensureDatabase();
    this.context.stdout.write("Database is ready.\n");
  }
}
