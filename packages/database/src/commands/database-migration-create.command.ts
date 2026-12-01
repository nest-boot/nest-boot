import { Command, Option } from "@nest-boot/command";

import { DatabaseCommand } from "./database.command.js";

/** Creates a migration using the same entity metadata as the application. */
@Command({
  paths: [["database", "migration", "create"]],
  usage: {
    description: "Generate a migration from the application's entity metadata.",
  },
})
export class DatabaseMigrationCreateCommand extends DatabaseCommand {
  name = Option.String("-n,--name");
  directory = Option.String("-p,--path");
  blank = Option.Boolean("-b,--blank", false);
  initial = Option.Boolean("-i,--initial", false);
  dump = Option.Boolean("-d,--dump", false);
  async execute(): Promise<void> {
    const result = await this.orm.migrator.create(
      this.directory,
      this.blank,
      this.initial,
      this.name,
    );
    if (this.dump) {
      this.context.stdout.write(`${result.diff.up.join("\n")}\n`);
    }
    this.context.stdout.write(
      result.fileName
        ? `Created ${result.fileName}\n`
        : "Schema is up-to-date.\n",
    );
  }
}
