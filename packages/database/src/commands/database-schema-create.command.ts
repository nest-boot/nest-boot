import { Command } from "@nest-boot/command";

import { DatabaseSchemaCommand } from "./database-schema.command.js";

/** Creates tables from current entity metadata. */
@Command({
  paths: [["database", "schema", "create"]],
  usage: { description: "Print CREATE SQL, or execute it with --run." },
})
export class DatabaseSchemaCreateCommand extends DatabaseSchemaCommand {
  async execute(): Promise<void> {
    const options = { schema: this.schema };
    if (this.dump || !this.run) {
      this.context.stdout.write(
        await this.orm.schema.getCreateSchemaSQL(options),
      );
    } else {
      await this.orm.schema.create(options);
    }
  }
}
