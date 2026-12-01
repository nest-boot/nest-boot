import { Command, Option } from "@nest-boot/command";

import { DatabaseSchemaCommand } from "./database-schema.command.js";

/** Updates tables from current entity metadata. */
@Command({
  paths: [["database", "schema", "update"]],
  usage: { description: "Print schema changes, or execute them with --run." },
})
export class DatabaseSchemaUpdateCommand extends DatabaseSchemaCommand {
  safe = Option.Boolean("--safe", false);
  dropTables = Option.Boolean("--drop-tables", true);
  async execute(): Promise<void> {
    const options = {
      schema: this.schema,
      safe: this.safe,
      dropTables: this.dropTables,
    };
    if (this.dump || !this.run) {
      this.context.stdout.write(
        await this.orm.schema.getUpdateSchemaSQL(options),
      );
    } else {
      await this.orm.schema.update(options);
    }
  }
}
