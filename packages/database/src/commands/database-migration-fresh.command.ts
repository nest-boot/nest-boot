import { Command, Option } from "@nest-boot/command";

import { DatabaseCommand } from "./database.command.js";

/** Drops the schema and reruns all migrations. */
@Command({
  paths: [["database", "migration", "fresh"]],
  usage: { description: "Drop the schema and rerun all migrations." },
})
export class DatabaseMigrationFreshCommand extends DatabaseCommand {
  dropDb = Option.Boolean("--drop-db", false);
  async execute(): Promise<void> {
    await this.orm.schema.drop({
      dropMigrationsTable: true,
      dropDb: this.dropDb,
    });
    await this.orm.migrator.up();
    this.context.stdout.write("Migrations reapplied.\n");
  }
}
