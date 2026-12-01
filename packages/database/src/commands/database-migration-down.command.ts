import { Command } from "@nest-boot/command";

import { DatabaseMigrationRangeCommand } from "./database-migration-range.command.js";

/** Reverts one migration unless an explicit target is provided. */
@Command({
  paths: [["database", "migration", "down"]],
  usage: { description: "Revert a migration or migrate down to a target." },
})
export class DatabaseMigrationDownCommand extends DatabaseMigrationRangeCommand {
  async execute(): Promise<void> {
    const reverted = await this.orm.migrator.down(this.migrationOptions());
    this.context.stdout.write(
      `Reverted ${String(reverted.length)} migration(s).\n`,
    );
  }
}
