import { DatabaseCreateCommand } from "./database-create.command.js";
import { DatabaseMigrationCheckCommand } from "./database-migration-check.command.js";
import { DatabaseMigrationCreateCommand } from "./database-migration-create.command.js";
import { DatabaseMigrationDownCommand } from "./database-migration-down.command.js";
import { DatabaseMigrationFreshCommand } from "./database-migration-fresh.command.js";
import { DatabaseMigrationInitCommand } from "./database-migration-init.command.js";
import { DatabaseMigrationListCommand } from "./database-migration-list.command.js";
import { DatabaseMigrationPendingCommand } from "./database-migration-pending.command.js";
import { DatabaseMigrationUpCommand } from "./database-migration-up.command.js";
import { DatabaseSchemaCreateCommand } from "./database-schema-create.command.js";
import { DatabaseSchemaDropCommand } from "./database-schema-drop.command.js";
import { DatabaseSchemaFreshCommand } from "./database-schema-fresh.command.js";
import { DatabaseSchemaUpdateCommand } from "./database-schema-update.command.js";
import { DatabaseSeederCreateCommand } from "./database-seeder-create.command.js";
import { DatabaseSeederRunCommand } from "./database-seeder-run.command.js";

/** Database commands discovered by the application's CommandModule. */
export const databaseCommands = [
  DatabaseCreateCommand,
  DatabaseMigrationInitCommand,
  DatabaseMigrationCreateCommand,
  DatabaseMigrationUpCommand,
  DatabaseMigrationDownCommand,
  DatabaseMigrationListCommand,
  DatabaseMigrationPendingCommand,
  DatabaseMigrationCheckCommand,
  DatabaseMigrationFreshCommand,
  DatabaseSchemaCreateCommand,
  DatabaseSchemaUpdateCommand,
  DatabaseSchemaDropCommand,
  DatabaseSchemaFreshCommand,
  DatabaseSeederCreateCommand,
  DatabaseSeederRunCommand,
];
