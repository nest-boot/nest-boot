import { Option } from "@nest-boot/command";

import { DatabaseCommand } from "./database.command.js";

/** Schema commands print SQL unless --run is supplied. */
export abstract class DatabaseSchemaCommand extends DatabaseCommand {
  run = Option.Boolean("-r,--run", false);
  dump = Option.Boolean("-d,--dump", false);
  schema = Option.String("--schema");
}
