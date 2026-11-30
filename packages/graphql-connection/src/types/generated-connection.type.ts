import { createConnection } from "../utils/index.js";

export type GeneratedConnection<Entity extends object> = ReturnType<
  typeof createConnection<Entity>
>;
