import { Command } from "@nest-boot/command";

import { DatabaseCommand } from "./database.command.js";

/** Returns a failing exit code when entity changes need another migration. */
@Command({
  paths: [["database", "migration", "check"]],
  usage: { description: "Exit with status 1 if a new migration is needed." },
})
export class DatabaseMigrationCheckCommand extends DatabaseCommand {
  async execute(): Promise<number> {
    const changed = await this.orm.migrator.checkSchema();
    this.context.stdout.write(
      changed
        ? "Schema changes require a migration.\n"
        : "Schema is up-to-date.\n",
    );
    return changed ? 1 : 0;
  }
}
