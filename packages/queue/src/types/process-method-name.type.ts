import type { JobPascalCase } from "./job-pascal-case.type.js";

/** Runtime method name corresponding to one job name. */
export type ProcessMethodName<S extends string> = `process${JobPascalCase<S>}`;
