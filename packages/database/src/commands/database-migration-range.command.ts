import type { MigrateOptions } from "@mikro-orm/core";
import { Option } from "@nest-boot/command";

import { DatabaseCommand } from "./database.command.js";

/** Shared migration range and target-schema options. */
export abstract class DatabaseMigrationRangeCommand extends DatabaseCommand {
  to = Option.String("-t,--to");
  from = Option.String("-f,--from");
  only = Option.String("-o,--only");
  schema = Option.String("--schema");
  protected migrationOptions(): MigrateOptions {
    if (this.only && (this.to !== undefined || this.from !== undefined)) {
      throw new Error("Use --only or --from/--to, not both.");
    }
    return {
      ...(this.to !== undefined ? { to: this.to === "0" ? 0 : this.to } : {}),
      ...(this.from !== undefined
        ? { from: this.from === "0" ? 0 : this.from }
        : {}),
      ...(this.only
        ? { migrations: this.only.split(/[, ]+/).filter(Boolean) }
        : {}),
      ...(this.schema ? { schema: this.schema } : {}),
    };
  }
}
