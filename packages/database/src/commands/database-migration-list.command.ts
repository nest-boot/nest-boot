import { Command, Option } from "@nest-boot/command";

import { DatabaseCommand } from "./database.command.js";

/** Lists executed migration names and timestamps. */
@Command({
  paths: [["database", "migration", "list"]],
  usage: { description: "List executed migrations." },
})
export class DatabaseMigrationListCommand extends DatabaseCommand {
  schema = Option.String("--schema");
  async execute(): Promise<void> {
    const rows = await this.orm.migrator.getExecuted({ schema: this.schema });
    this.context.stdout.write(
      rows.length
        ? rows
            .map((row) => `${row.name}\t${row.executed_at.toISOString()}`)
            .join("\n") + "\n"
        : "No executed migrations.\n",
    );
  }
}
