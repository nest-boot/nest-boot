import { Command, Option } from "@nest-boot/command";

import { DatabaseSchemaCommand } from "./database-schema.command.js";

/** Drops the schema's mapped tables. */
@Command({
  paths: [["database", "schema", "drop"]],
  usage: { description: "Print DROP SQL, or execute it with --run." },
})
export class DatabaseSchemaDropCommand extends DatabaseSchemaCommand {
  dropMigrationsTable = Option.Boolean("--drop-migrations-table", false);
  async execute(): Promise<void> {
    const options = {
      schema: this.schema,
      dropMigrationsTable: this.dropMigrationsTable,
    };
    if (this.dump || !this.run) {
      this.context.stdout.write(
        await this.orm.schema.getDropSchemaSQL(options),
      );
    } else {
      await this.orm.schema.drop(options);
    }
  }
}
