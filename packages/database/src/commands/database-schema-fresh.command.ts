import { Command, Option } from "@nest-boot/command";

import { DatabaseCommand } from "./database.command.js";

/** Recreates tables from current entity metadata. */
@Command({
  paths: [["database", "schema", "fresh"]],
  usage: { description: "Drop and recreate the schema with --run." },
})
export class DatabaseSchemaFreshCommand extends DatabaseCommand {
  run = Option.Boolean("-r,--run", false);
  schema = Option.String("--schema");
  seed = Option.String("--seed");
  async execute(): Promise<void> {
    if (!this.run) {
      throw new Error("database schema fresh requires --run.");
    }
    await this.orm.schema.refresh({ schema: this.schema });
    if (this.seed) {
      await this.orm.seeder.seedString(this.seed);
    }
    this.context.stdout.write("Schema recreated.\n");
  }
}
