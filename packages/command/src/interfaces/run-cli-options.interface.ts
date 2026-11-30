/** Settings for locating and executing an application's CLI entry script. */
export interface RunCliOptions {
  /** Application directory; defaults to process.cwd(), not the home directory. */
  cwd?: string;
  /** Prefer dist/cli.js; defaults to NODE_ENV === "production". */
  production?: boolean;
}
