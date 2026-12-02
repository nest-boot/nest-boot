import { Command, Option } from "@nest-boot/command";

import { DatabaseCommand } from "./database.command.js";

/** Lists migrations not yet applied. */
@Command({
  paths: [["database", "migration", "pending"]],
  usage: { description: "List pending migrations." },
})
export class DatabaseMigrationPendingCommand extends DatabaseCommand {
  schema = Option.String("--schema");
  async execute(): Promise<void> {
    const rows = await this.orm.migrator.getPending({ schema: this.schema });
    this.context.stdout.write(
      rows.length
        ? rows.map((row) => row.name).join("\n") + "\n"
        : "No pending migrations.\n",
    );
  }
}
