import { Command, Option } from "@nest-boot/command";

import { DatabaseCommand } from "./database.command.js";

/** Executes the configured default seeder or a named seeder. */
@Command({
  paths: [["database", "seeder", "run"]],
  usage: { description: "Run the default seeder, or select one with --class." },
})
export class DatabaseSeederRunCommand extends DatabaseCommand {
  className = Option.String("-c,--class");
  async execute(): Promise<void> {
    const name =
      this.className ??
      this.orm.config.get("seeder").defaultSeeder ??
      "DatabaseSeeder";
    await this.orm.seeder.seedString(name);
    this.context.stdout.write(`Executed ${name}.\n`);
  }
}
