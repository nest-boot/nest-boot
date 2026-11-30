import type { DatabaseDriverConstructor } from "../types/database-driver-constructor.type.js";

/** Database driver configuration for MikroORM. */
export interface DriverConfig {
  /** Database driver class constructor. */
  driver?: DatabaseDriverConstructor;
}
