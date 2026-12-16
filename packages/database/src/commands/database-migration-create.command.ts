import { Command, Option } from "@nest-boot/command";

import { resolveMigrationDirectory } from "../utils/resolve-migration-directory.util.js";
import { writeMigrationIndex } from "../utils/write-migration-index.util.js";
import { DatabaseCommand } from "./database.command.js";

/** Creates a migration using the same entity metadata as the application. */
@Command({
  paths: [["database", "migration", "create"]],
  usage: {
    description: "Generate a migration from the application's entity metadata.",
  },
})
export class DatabaseMigrationCreateCommand extends DatabaseCommand {
  initial = Option.Boolean("-i,--initial", false);
  dump = Option.Boolean("-d,--dump", false);
  async execute(): Promise<void> {
    const { migrator } = this.orm;
    const result = this.initial
      ? await migrator.createInitial()
      : await migrator.create();
    if (result.fileName.endsWith(".ts")) {
      await writeMigrationIndex(
        resolveMigrationDirectory(this.orm.config),
        result.fileName,
      );
    }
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
