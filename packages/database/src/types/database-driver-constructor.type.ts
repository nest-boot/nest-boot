import { Configuration, IDatabaseDriver } from "@mikro-orm/core";

/** Constructor type for a MikroORM database driver. */
export type DatabaseDriverConstructor = new (
  config: Configuration,
) => IDatabaseDriver;
