import { Command } from "@nest-boot/command";

import { DatabaseMigrationRangeCommand } from "./database-migration-range.command.js";

/** Applies pending migrations. */
@Command({
  paths: [["database", "migration", "up"]],
  usage: { description: "Apply pending migrations." },
})
export class DatabaseMigrationUpCommand extends DatabaseMigrationRangeCommand {
  async execute(): Promise<void> {
    const applied = await this.orm.migrator.up(this.migrationOptions());
    this.context.stdout.write(
      `Applied ${String(applied.length)} migration(s).\n`,
    );
  }
}
